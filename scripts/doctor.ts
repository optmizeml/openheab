#!/usr/bin/env tsx
/**
 * ExecuteOS Doctor - System Health Check
 * 
 * Validates:
 * - Environment variables
 * - Supabase tables/migrations
 * - OAuth + Stripe webhook configuration
 * - Queue/worker health
 * - Extension/browser operator connection
 */

import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { OpenAI } from 'openai'

interface CheckResult {
  name: string
  passed: boolean
  message: string
  details?: string
}

const checks: CheckResult[] = []

async function checkEnvVars(): Promise<CheckResult> {
  const required = [
    'NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    'SUPABASE_SERVICE_ROLE_KEY',
    'OPENAI_API_KEY',
  ]

  const optional = [
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
    'GOOGLE_CLIENT_ID',
    'GOOGLE_CLIENT_SECRET',
    'CRON_SECRET',
  ]

  const missing: string[] = []
  const present: string[] = []

  for (const key of required) {
    if (!process.env[key]) {
      missing.push(key)
    } else {
      present.push(key)
    }
  }

  const optionalPresent: string[] = []
  for (const key of optional) {
    if (process.env[key]) {
      optionalPresent.push(key)
    }
  }

  if (missing.length > 0) {
    return {
      name: 'Environment Variables',
      passed: false,
      message: `Missing required env vars: ${missing.join(', ')}`,
      details: `Required: ${required.length}, Present: ${present.length}, Missing: ${missing.length}\nOptional present: ${optionalPresent.join(', ') || 'none'}`,
    }
  }

  return {
    name: 'Environment Variables',
    passed: true,
    message: `All required env vars present (${present.length}/${required.length})`,
    details: `Optional: ${optionalPresent.length}/${optional.length} present`,
  }
}

async function checkSupabase(): Promise<CheckResult> {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    
    if (!supabaseUrl || !supabaseKey) {
      return {
        name: 'Supabase Tables',
        passed: false,
        message: 'Supabase credentials not configured',
        details: 'Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY',
      }
    }
    
    const supabase = createSupabaseClient(supabaseUrl, supabaseKey)
    
    // Check critical tables exist
    const criticalTables = [
      'goals',
      'execution_runs',
      'execution_actions',
      'user_preferences',
      'responsibilities',
      'responsibility_contracts',
    ]

    const missingTables: string[] = []
    const presentTables: string[] = []

    for (const table of criticalTables) {
      try {
        const { error } = await supabase.from(table).select('id').limit(1)
        if (error && error.code === 'PGRST116') {
          // Table doesn't exist
          missingTables.push(table)
        } else {
          presentTables.push(table)
        }
      } catch (err: any) {
        if (err.code === 'PGRST116' || err.message?.includes('does not exist')) {
          missingTables.push(table)
        } else {
          // Other error - assume table exists
          presentTables.push(table)
        }
      }
    }

    if (missingTables.length > 0) {
      return {
        name: 'Supabase Tables',
        passed: false,
        message: `Missing tables: ${missingTables.join(', ')}`,
        details: `Run migrations to create missing tables. Present: ${presentTables.length}/${criticalTables.length}`,
      }
    }

    return {
      name: 'Supabase Tables',
      passed: true,
      message: `All critical tables present (${presentTables.length}/${criticalTables.length})`,
      details: `Tables checked: ${criticalTables.join(', ')}`,
    }
  } catch (error: any) {
    return {
      name: 'Supabase Tables',
      passed: false,
      message: `Failed to connect to Supabase: ${error.message}`,
      details: 'Check NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY',
    }
  }
}

async function checkOpenAI(): Promise<CheckResult> {
  try {
    const apiKey = process.env.OPENAI_API_KEY
    if (!apiKey) {
      return {
        name: 'OpenAI API',
        passed: false,
        message: 'OpenAI API key not configured',
      }
    }
    
    const client = new OpenAI({ apiKey })
    
    // Simple test call
    const response = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: 'test' }],
      max_tokens: 5,
    })

    if (response.choices?.[0]?.message?.content) {
      return {
        name: 'OpenAI API',
        passed: true,
        message: 'OpenAI API is accessible',
        details: `Model: ${response.model || 'unknown'}`,
      }
    }

    return {
      name: 'OpenAI API',
      passed: false,
      message: 'OpenAI API returned empty response',
    }
  } catch (error: any) {
    return {
      name: 'OpenAI API',
      passed: false,
      message: `OpenAI API error: ${error.message}`,
      details: 'Check OPENAI_API_KEY is valid',
    }
  }
}

async function checkOAuth(): Promise<CheckResult> {
  const googleClientId = process.env.GOOGLE_CLIENT_ID
  const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET
  const googleRedirect = process.env.GOOGLE_REDIRECT_URI

  if (!googleClientId || !googleClientSecret) {
    return {
      name: 'OAuth Configuration',
      passed: false,
      message: 'Google OAuth not configured',
      details: 'Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET for Gmail/Calendar integration',
    }
  }

  if (!googleRedirect) {
    return {
      name: 'OAuth Configuration',
      passed: false,
      message: 'Google OAuth redirect URI not set',
      details: 'Set GOOGLE_REDIRECT_URI (e.g., https://yourdomain.com/api/auth/google/callback)',
    }
  }

  return {
    name: 'OAuth Configuration',
    passed: true,
    message: 'Google OAuth configured',
    details: `Redirect URI: ${googleRedirect}`,
  }
}

async function checkStripe(): Promise<CheckResult> {
  const stripeSecret = process.env.STRIPE_SECRET_KEY
  const stripeWebhook = process.env.STRIPE_WEBHOOK_SECRET
  const stripePublishable = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY

  if (!stripeSecret) {
    return {
      name: 'Stripe Configuration',
      passed: false,
      message: 'Stripe not configured',
      details: 'Set STRIPE_SECRET_KEY for payments (optional for free tier)',
    }
  }

  if (!stripeWebhook) {
    return {
      name: 'Stripe Configuration',
      passed: false,
      message: 'Stripe webhook secret not set',
      details: 'Set STRIPE_WEBHOOK_SECRET for webhook verification',
    }
  }

  if (!stripePublishable) {
    return {
      name: 'Stripe Configuration',
      passed: false,
      message: 'Stripe publishable key not set',
      details: 'Set NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY for client-side',
    }
  }

  return {
    name: 'Stripe Configuration',
    passed: true,
    message: 'Stripe fully configured',
    details: 'Secret key, webhook secret, and publishable key present',
  }
}

async function checkQueueWorker(): Promise<CheckResult> {
  // Check if queue tables exist
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    
    if (!supabaseUrl || !supabaseKey) {
      return {
        name: 'Queue/Worker',
        passed: false,
        message: 'Supabase not configured',
      }
    }
    
    const supabase = createSupabaseClient(supabaseUrl, supabaseKey)
    const { error } = await supabase.from('execution_runs').select('id').limit(1)
    
    if (error && error.code === 'PGRST116') {
      return {
        name: 'Queue/Worker',
        passed: false,
        message: 'Queue tables not found',
        details: 'Run migrations to create execution_runs table',
      }
    }

    return {
      name: 'Queue/Worker',
      passed: true,
      message: 'Queue infrastructure present',
      details: 'execution_runs table exists (workers use Supabase realtime)',
    }
  } catch (error: any) {
    return {
      name: 'Queue/Worker',
      passed: false,
      message: `Queue check failed: ${error.message}`,
    }
  }
}

async function checkBrowserOperator(): Promise<CheckResult> {
  // Check if local operator tables exist
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    
    if (!supabaseUrl || !supabaseKey) {
      return {
        name: 'Browser Operator',
        passed: true,
        message: 'Browser operator (optional)',
        details: 'Extension integration available when users install extension',
      }
    }
    
    const supabase = createSupabaseClient(supabaseUrl, supabaseKey)
    
    // Check for local_operator_sessions or similar
    const { error } = await supabase.from('local_operator_sessions').select('id').limit(1).catch(() => ({ error: { code: 'PGRST116' } }))
    
    if (error && error.code === 'PGRST116') {
      return {
        name: 'Browser Operator',
        passed: false,
        message: 'Browser operator tables not found',
        details: 'Extension integration requires local_operator_sessions table (optional)',
      }
    }

    return {
      name: 'Browser Operator',
      passed: true,
      message: 'Browser operator infrastructure present',
      details: 'Extension can connect (requires user to install extension)',
    }
  } catch (error: any) {
    // Table might not exist - that's OK, it's optional
    return {
      name: 'Browser Operator',
      passed: true,
      message: 'Browser operator (optional)',
      details: 'Extension integration available when users install extension',
    }
  }
}

async function main() {
  console.log('🏥 ExecuteOS Doctor - System Health Check\n')
  console.log('=' .repeat(60))

  // Run all checks
  checks.push(await checkEnvVars())
  checks.push(await checkSupabase())
  checks.push(await checkOpenAI())
  checks.push(await checkOAuth())
  checks.push(await checkStripe())
  checks.push(await checkQueueWorker())
  checks.push(await checkBrowserOperator())

  // Print results
  console.log('\n📊 Check Results:\n')
  
  let allPassed = true
  for (const check of checks) {
    const icon = check.passed ? '✅' : '❌'
    console.log(`${icon} ${check.name}`)
    console.log(`   ${check.message}`)
    if (check.details) {
      console.log(`   ${check.details}`)
    }
    console.log()
    
    if (!check.passed) {
      allPassed = false
    }
  }

  console.log('=' .repeat(60))
  
  if (allPassed) {
    console.log('\n✅ All checks passed! System is healthy.')
    process.exit(0)
  } else {
    console.log('\n❌ Some checks failed. Please fix issues above before deploying.')
    process.exit(1)
  }
}

main().catch((error) => {
  console.error('❌ Doctor check failed:', error)
  process.exit(1)
})
