#!/usr/bin/env tsx
/**
 * Production config verifier (npm run verify:prod).
 * Fails hard if any required config is missing.
 * - Required env vars
 * - Supabase migrations present
 * - OAuth redirect URI matches deployment domain (hint check)
 * - Stripe webhook secret configured
 * - Health route exists; optional VERIFY_PROD_URL for live healthz <2s
 */

import { existsSync, readdirSync } from 'fs'
import { join } from 'path'

const colors = { reset: '\x1b[0m', green: '\x1b[32m', red: '\x1b[31m', yellow: '\x1b[33m', blue: '\x1b[34m' }
function log(msg: string, color: keyof typeof colors = 'reset') {
  console.log(`${colors[color]}${msg}${colors.reset}`)
}

const REQUIRED_ENV = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'NEXT_PUBLIC_APP_URL',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GOOGLE_REDIRECT_URI',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
] as const

function checkEnv(): boolean {
  log('\nRequired env vars...', 'blue')
  const missing = REQUIRED_ENV.filter((k) => !process.env[k] || process.env[k]!.startsWith('your-') || process.env[k] === 'change-me-in-production')
  if (missing.length) {
    missing.forEach((k) => log(`  ✗ ${k} missing or placeholder`, 'red'))
    return false
  }
  const stripePk = process.env.STRIPE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
  if (!stripePk || stripePk.startsWith('pk_test_your-') || stripePk.startsWith('pk_live_your-')) {
    log('  ✗ Stripe publishable key missing (set STRIPE_PUBLISHABLE_KEY or NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY)', 'red')
    return false
  }
  log('  ✓ All required env vars set', 'green')
  return true
}

function checkMigrations(): boolean {
  log('\nSupabase migrations...', 'blue')
  const dir = join(process.cwd(), 'supabase', 'migrations')
  if (!existsSync(dir)) {
    log('  ✗ supabase/migrations not found', 'red')
    return false
  }
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql'))
  if (files.length === 0) {
    log('  ✗ No .sql migrations in supabase/migrations', 'red')
    return false
  }
  log(`  ✓ Migrations directory found (${files.length} files)`, 'green')
  return true
}

function checkOAuthRedirect(): boolean {
  log('\nOAuth redirect URI...', 'blue')
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || ''
  const redirect = process.env.GOOGLE_REDIRECT_URI || ''
  if (!redirect.startsWith(appUrl)) {
    log(`  ⚠ GOOGLE_REDIRECT_URI should start with NEXT_PUBLIC_APP_URL (${appUrl})`, 'yellow')
    log(`    Current: ${redirect}`, 'yellow')
    // Don't fail; only warn. Production may use different domain.
  } else {
    log('  ✓ Redirect URI matches app URL base', 'green')
  }
  return true
}

function checkStripeWebhook(): boolean {
  log('\nStripe webhook secret...', 'blue')
  const secret = process.env.STRIPE_WEBHOOK_SECRET || ''
  if (!secret || secret.startsWith('whsec_your-') || secret.length < 20) {
    log('  ✗ STRIPE_WEBHOOK_SECRET not configured', 'red')
    return false
  }
  log('  ✓ Stripe webhook secret configured', 'green')
  return true
}

function checkHealthRoute(): boolean {
  log('\nHealth endpoint (route exists)...', 'blue')
  const route = join(process.cwd(), 'app', 'api', 'healthz', 'route.ts')
  if (!existsSync(route)) {
    log('  ✗ app/api/healthz/route.ts not found', 'red')
    return false
  }
  log('  ✓ Health route exists', 'green')
  return true
}

async function checkHealthzLive(): Promise<boolean> {
  const url = process.env.VERIFY_PROD_URL
  if (!url) return true
  log('\nHealthz live (<2s)...', 'blue')
  try {
    const start = Date.now()
    const res = await fetch(`${url.replace(/\/$/, '')}/api/healthz`, { signal: AbortSignal.timeout(5000) })
    const ms = Date.now() - start
    if (!res.ok) {
      log(`  ✗ healthz returned ${res.status}`, 'red')
      return false
    }
    if (ms > 2000) {
      log(`  ✗ healthz took ${ms}ms (max 2000ms)`, 'red')
      return false
    }
    log(`  ✓ healthz OK in ${ms}ms`, 'green')
    return true
  } catch (e: any) {
    log(`  ✗ healthz request failed: ${e?.message || e}`, 'red')
    return false
  }
}

async function main() {
  log('🔍 verify:prod — production config check', 'blue')
  log('='.repeat(50), 'blue')

  const results: { name: string; passed: boolean }[] = []
  results.push({ name: 'Required env vars', passed: checkEnv() })
  results.push({ name: 'Supabase migrations', passed: checkMigrations() })
  results.push({ name: 'OAuth redirect URI', passed: checkOAuthRedirect() })
  results.push({ name: 'Stripe webhook secret', passed: checkStripeWebhook() })
  results.push({ name: 'Health route', passed: checkHealthRoute() })
  results.push({ name: 'Healthz live (optional)', passed: await checkHealthzLive() })

  log('\n' + '='.repeat(50), 'blue')
  log('VERIFY:PROD SUMMARY', 'blue')
  log('='.repeat(50), 'blue')
  results.forEach((r) => log(`${r.passed ? '✓' : '✗'} ${r.name}`, r.passed ? 'green' : 'red'))
  const passed = results.filter((r) => r.passed).length
  const total = results.length
  log(`\n${passed}/${total} checks passed`, passed === total ? 'green' : 'red')

  if (passed === total) {
    log('\n✅ verify:prod PASSED', 'green')
    process.exit(0)
  } else {
    log('\n❌ verify:prod FAILED — fix missing config', 'red')
    process.exit(1)
  }
}

main().catch((e) => {
  log(`\n✗ ${e?.message || e}`, 'red')
  process.exit(1)
})
