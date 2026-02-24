// Environment variable validation
import { z } from 'zod'

const isProduction = process.env.NODE_ENV === 'production'
const isDevelopment = process.env.NODE_ENV === 'development'

// Helper to create better error messages
function createEnvError(varName: string, reason: string, remediation?: string): string {
  let message = `Missing or invalid environment variable: ${varName}\n`
  message += `Reason: ${reason}\n`
  if (remediation) {
    message += `\nRemediation:\n${remediation}\n`
  }
  message += `\nAdd this to your .env.local file:\n${varName}=your-value-here`
  return message
}

const envSchema = z.object({
  // Required (always)
  NEXT_PUBLIC_SUPABASE_URL: z.string().url({
    message: createEnvError(
      'NEXT_PUBLIC_SUPABASE_URL',
      'Must be a valid Supabase project URL',
      'Get this from your Supabase project settings: https://app.supabase.com/project/_/settings/api'
    ),
  }),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1, {
    message: createEnvError(
      'NEXT_PUBLIC_SUPABASE_ANON_KEY',
      'Must be a non-empty string',
      'Get this from your Supabase project settings: https://app.supabase.com/project/_/settings/api'
    ),
  }),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1, {
    message: createEnvError(
      'SUPABASE_SERVICE_ROLE_KEY',
      'Must be a non-empty string',
      'Get this from your Supabase project settings: https://app.supabase.com/project/_/settings/api\n⚠️  Keep this secret! Never commit it to git.'
    ),
  }),
  OPENAI_API_KEY: z.string().startsWith('sk-', {
    message: createEnvError(
      'OPENAI_API_KEY',
      'Must start with "sk-"',
      'Get this from: https://platform.openai.com/api-keys\n⚠️  Keep this secret! Never commit it to git.'
    ),
  }),
  NEXT_PUBLIC_APP_URL: z.string().url().optional().default('http://localhost:3000'),
  
  // Stripe (optional for local dev, warnings in prod if billing enabled)
  STRIPE_SECRET_KEY: z.string().startsWith('sk_').optional(),
  STRIPE_WEBHOOK_SECRET: z.string().startsWith('whsec_').optional(),
  STRIPE_PUBLISHABLE_KEY: z.string().startsWith('pk_').optional(),
  
  // Optional
  NEXT_PUBLIC_BETA_INVITE_ONLY: z.string().optional(),
  CLOSED_BETA: z.string().optional(), // Enable closed beta mode
  CLOSED_BETA_ALLOWLIST: z.string().optional(), // Comma-separated email allowlist
  NEXT_PUBLIC_CLOSED_BETA: z.string().optional(), // For client-side badge display
  ADMIN_EMAILS: z.string().optional(),
  FIRST_ADMIN_EMAIL: z.string().email().optional(),
  CRON_SECRET: z.string().optional(),
  ENABLE_BILLING: z.string().optional(), // Set to 'true' to enable billing features
  
  // OAuth (optional for local dev)
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_REDIRECT_URI: z.string().url().optional(),
  SLACK_CLIENT_ID: z.string().optional(),
  SLACK_CLIENT_SECRET: z.string().optional(),
})

type Env = z.infer<typeof envSchema>

let validatedEnv: Env | null = null
let validationError: z.ZodError | null = null

export function validateEnv(): { 
  valid: boolean
  env?: Env
  error?: z.ZodError
  missing: string[]
  errors: string[]
  warnings: string[]
} {
  if (validatedEnv) {
    return { valid: true, env: validatedEnv, missing: [], errors: [], warnings: [] }
  }

  if (validationError) {
    const missing = validationError.errors
      .filter(e => e.code === 'invalid_type' && e.received === 'undefined')
      .map(e => e.path.join('.'))
    const errors = validationError.errors
      .filter(e => e.code !== 'invalid_type' || e.received !== 'undefined')
      .map(e => e.message || `${e.path.join('.')}: ${e.message}`)
    const warnings: string[] = []
    
    // In dev, missing optional vars are warnings, not errors
    if (isDevelopment) {
      const optionalMissing = missing.filter(m => 
        ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'GOOGLE_CLIENT_ID', 'SLACK_CLIENT_ID'].includes(m)
      )
      warnings.push(...optionalMissing.map(m => `${m} is optional in development`))
    }
    
    return { valid: false, error: validationError, missing, errors, warnings }
  }

  try {
    validatedEnv = envSchema.parse({
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
      OPENAI_API_KEY: process.env.OPENAI_API_KEY,
      NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
      STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
      STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
      STRIPE_PUBLISHABLE_KEY: process.env.STRIPE_PUBLISHABLE_KEY,
      NEXT_PUBLIC_BETA_INVITE_ONLY: process.env.NEXT_PUBLIC_BETA_INVITE_ONLY,
      ADMIN_EMAILS: process.env.ADMIN_EMAILS,
      FIRST_ADMIN_EMAIL: process.env.FIRST_ADMIN_EMAIL,
      CRON_SECRET: process.env.CRON_SECRET,
      ENABLE_BILLING: process.env.ENABLE_BILLING,
      GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
      GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
      GOOGLE_REDIRECT_URI: process.env.GOOGLE_REDIRECT_URI,
      SLACK_CLIENT_ID: process.env.SLACK_CLIENT_ID,
      SLACK_CLIENT_SECRET: process.env.SLACK_CLIENT_SECRET,
    })
    
    const warnings: string[] = []
    // Warn about missing optional vars
    if (isDevelopment) {
      // In dev, missing optional vars are just informational
      if (!validatedEnv.STRIPE_SECRET_KEY) {
        warnings.push('STRIPE_SECRET_KEY is optional in development (billing will be disabled)')
      }
      if (!validatedEnv.STRIPE_WEBHOOK_SECRET) {
        warnings.push('STRIPE_WEBHOOK_SECRET is optional in development (webhooks will return 503)')
      }
      if (!validatedEnv.GOOGLE_CLIENT_ID) {
        warnings.push('GOOGLE_CLIENT_ID is optional in development (Google OAuth will be disabled)')
      }
    } else if (isProduction) {
      // In production, warn if billing is enabled but Stripe vars are missing
      if (process.env.ENABLE_BILLING === 'true') {
        if (!process.env.STRIPE_SECRET_KEY) {
          warnings.push('STRIPE_SECRET_KEY is missing but ENABLE_BILLING=true (billing will not work)')
        }
        if (!process.env.STRIPE_WEBHOOK_SECRET) {
          warnings.push('STRIPE_WEBHOOK_SECRET is missing but ENABLE_BILLING=true (webhooks will not work)')
        }
      }
    }
    
    return { valid: true, env: validatedEnv, missing: [], errors: [], warnings }
  } catch (error) {
    if (error instanceof z.ZodError) {
      validationError = error
      const missing = error.errors
        .filter(e => e.code === 'invalid_type' && e.received === 'undefined')
        .map(e => e.path.join('.'))
      
      // Format errors with better messages
      const errors = error.errors.map(e => {
        const path = e.path.join('.')
        // Use custom message if available, otherwise format a helpful one
        if (e.message && e.message.includes('Remediation')) {
          return e.message
        }
        return createEnvError(
          path,
          e.message || 'Invalid value',
          `Check the value of ${path} in your environment variables`
        )
      })
      
      const warnings: string[] = []
      // In dev, missing optional vars are warnings (but they shouldn't cause validation to fail)
      // Note: Optional vars won't be in missing[] because they're marked as optional in schema
      
      return { valid: false, error, missing, errors, warnings }
    }
    throw error
  }
}

export function getEnv(): Env {
  const result = validateEnv()
  if (!result.valid) {
    throw new Error('Environment validation failed. Use validateEnv() to check before calling getEnv().')
  }
  return result.env!
}

export function isEnvValid(): boolean {
  return validateEnv().valid
}

/**
 * Get formatted error message for environment validation failures
 * Useful for displaying to users or in logs
 */
export function getEnvValidationMessage(): string {
  const result = validateEnv()
  
  if (result.valid) {
    return 'Environment validation: ✅ All required variables are set'
  }
  
  const lines: string[] = []
  lines.push('❌ Environment Validation Failed\n')
  
  if (result.missing.length > 0) {
    lines.push('Missing required variables:')
    result.missing.forEach(v => {
      lines.push(`  - ${v}`)
    })
    lines.push('')
  }
  
  if (result.errors.length > 0) {
    lines.push('Validation errors:')
    result.errors.forEach(e => {
      lines.push(`  - ${e}`)
    })
    lines.push('')
  }
  
  if (result.warnings.length > 0) {
    lines.push('Warnings:')
    result.warnings.forEach(w => {
      lines.push(`  ⚠️  ${w}`)
    })
    lines.push('')
  }
  
  lines.push('See .env.example for required variables.')
  
  return lines.join('\n')
}
