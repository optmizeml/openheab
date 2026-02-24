#!/usr/bin/env tsx
/**
 * Production environment validation (no deploy).
 * Validates required env, NEXT_PUBLIC_*, Stripe key patterns, OAuth redirects,
 * migrations. Writes PROD_ENV_REPORT.md with ✅/❌ checklist.
 */

import { existsSync, readdirSync } from 'fs'
import { writeFileSync } from 'fs'
import { join } from 'path'

const REPORT_PATH = join(process.cwd(), 'PROD_ENV_REPORT.md')

interface CheckResult {
  name: string
  passed: boolean
  detail?: string
}

const results: CheckResult[] = []

function pass(name: string, detail?: string) {
  results.push({ name, passed: true, detail })
}
function fail(name: string, detail?: string) {
  results.push({ name, passed: false, detail })
}

// Required for production (GOOGLE_REDIRECT_URI optional if NEXT_PUBLIC_APP_URL set — computed in checkOAuthRedirect)
const REQUIRED_ENV = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'NEXT_PUBLIC_APP_URL',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'OPENAI_API_KEY',
] as const

const NEXT_PUBLIC_REQUIRED = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'NEXT_PUBLIC_APP_URL',
] as const

// Known placeholder or compromised-looking patterns (do not log actual keys)
const STRIPE_SECRET_BAD_PATTERNS = ['sk_live_your-', 'sk_test_your-', 'sk_live_placeholder', 'sk_test_placeholder']
const STRIPE_WEBHOOK_BAD_PATTERNS = ['whsec_your-', 'whsec_placeholder']

function checkRequiredEnv(): void {
  const missing = REQUIRED_ENV.filter(
    (k) => !process.env[k] || process.env[k]!.startsWith('your-') || process.env[k] === 'change-me-in-production'
  )
  if (missing.length === 0) pass('Required env vars (Supabase, OAuth, Stripe, OpenAI)', 'All set')
  else fail('Required env vars', `Missing or placeholder: ${missing.join(', ')}`)
}

function checkNextPublic(): void {
  const missing = NEXT_PUBLIC_REQUIRED.filter(
    (k) => !process.env[k] || process.env[k]!.startsWith('your-') || process.env[k] === 'change-me-in-production'
  )
  if (missing.length === 0) pass('NEXT_PUBLIC_* required', 'All set')
  else fail('NEXT_PUBLIC_* required', `Missing: ${missing.join(', ')}`)
}

function checkStripeKeys(): void {
  const secret = process.env.STRIPE_SECRET_KEY || ''
  const webhook = process.env.STRIPE_WEBHOOK_SECRET || ''
  const pk = process.env.STRIPE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || ''
  let ok = true
  if (!secret || STRIPE_SECRET_BAD_PATTERNS.some((p) => secret.startsWith(p))) {
    fail('Stripe secret key', 'Missing or placeholder (rotate if compromised)')
    ok = false
  }
  if (!webhook || STRIPE_WEBHOOK_BAD_PATTERNS.some((p) => webhook.startsWith(p)) || webhook.length < 20) {
    fail('Stripe webhook secret', 'Missing or placeholder')
    ok = false
  }
  if (!pk || pk.startsWith('pk_test_your-') || pk.startsWith('pk_live_your-')) {
    fail('Stripe publishable key', 'Set STRIPE_PUBLISHABLE_KEY or NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY')
    ok = false
  }
  if (ok) pass('Stripe keys', 'Not placeholder; webhook secret configured')
}

function checkOAuthRedirect(): void {
  const isProd = process.env.NODE_ENV === 'production' || process.env.LAUNCH === '1'
  const { getPublicBaseUrl, getOAuthRedirectUri } = require('../lib/connectors/oauth-redirect') as typeof import('../lib/connectors/oauth-redirect')
  const baseUrl = getPublicBaseUrl(null)
  const computedRedirect = getOAuthRedirectUri('google', null)

  if (isProd && !process.env.NEXT_PUBLIC_APP_URL?.trim()) {
    fail('OAuth redirect (prod/launch)', 'NEXT_PUBLIC_APP_URL is required in production/launch')
    return
  }
  if (!baseUrl && !computedRedirect) {
    fail('OAuth redirect URI', 'NEXT_PUBLIC_APP_URL or VERCEL_URL not set; cannot compute redirect')
    return
  }
  if (isProd && baseUrl && (!baseUrl.startsWith('https://') || baseUrl.includes('localhost'))) {
    fail('OAuth redirect (prod/launch)', 'NEXT_PUBLIC_APP_URL must be https and non-localhost in production')
    return
  }
  const envRedirect = (process.env.GOOGLE_REDIRECT_URI || '').replace(/\/$/, '')
  const expected = computedRedirect || (baseUrl ? `${baseUrl}/api/auth/google/callback` : '')
  if (envRedirect && envRedirect !== expected && !envRedirect.startsWith(baseUrl || '')) {
    fail('OAuth redirect URI', `GOOGLE_REDIRECT_URI should match computed: ${expected}`)
  } else {
    pass('OAuth redirect URI', computedRedirect ? `Computed: ${computedRedirect}` : 'Base URL set')
  }
}

function checkSentry(): void {
  const dsn = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN || ''
  if (dsn && !dsn.startsWith('https://your-') && dsn.length > 20) {
    pass('Sentry DSN', 'Configured')
  } else {
    fail('Sentry DSN', 'Set SENTRY_DSN or NEXT_PUBLIC_SENTRY_DSN for production')
  }
}

function checkSerpApi(): void {
  const key = process.env.SERPAPI_API_KEY || process.env.SEARCH_API_KEY || ''
  if (key && !key.startsWith('your-')) {
    pass('SerpAPI / Search API (optional)', 'Configured')
  } else {
    pass('SerpAPI / Search API (optional)', 'Not set; search features may be limited')
  }
}

const REQUIRED_MIGRATIONS = [
  '092_execution_runs_paused_status.sql',
  '098_user_preferences_upsert_safety.sql',
  '101_run_waits.sql',
  '102_check_run_waits.sql',
  '105_operational_profiles.sql',
  '106_public_artifacts.sql',
  '107_delegation_v2.sql',
  '108_rate_limits.sql',
  '109_delegation_status_machine.sql',
  '110_check_launch_migrations.sql',
]
const RECOMMENDED_MIGRATIONS = [
  '090_universal_permission_engine.sql', // identities, permissions_grants
  '040_marketplace.sql', // marketplace_packs, pack_installations
  '091_skill_recipes.sql', // skill_recipes for replay
]

function checkMigrations(): void {
  const dir = join(process.cwd(), 'supabase', 'migrations')
  if (!existsSync(dir)) {
    fail('Supabase migrations', 'supabase/migrations not found')
    return
  }
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql'))
  if (files.length === 0) {
    fail('Supabase migrations', 'No .sql files')
  } else {
    pass('Supabase migrations', `${files.length} migration files present`)
  }
  const present = readdirSync(dir)
  const missing = REQUIRED_MIGRATIONS.filter((m) => !present.includes(m))
  if (missing.length === 0) {
    pass('Required migrations (execution_runs, user_preferences, run_waits)', '092, 098, 101, 102 present')
  } else {
    fail('Required migrations', `Missing: ${missing.join(', ')}`)
  }
  const missingRec = RECOMMENDED_MIGRATIONS.filter((m) => !present.includes(m))
  if (missingRec.length === 0) {
    pass('Recommended migrations (identity, marketplace, skill_recipes)', '090, 040, 091 present')
  } else {
    pass('Recommended migrations (identity, marketplace, skills)', `Optional: ${missingRec.join(', ')} not present`)
  }
}

async function checkMigrationsAppliedInDb(): Promise<void> {
  try {
    const { checkMigrationsApplied } = await import('../lib/supabase/check-migrations-applied')
    const report = await checkMigrationsApplied()
    if (report.ok) {
      pass('Migrations applied in DB', 'execution_runs status, user_preferences unique, try_acquire_run_leader_lease, run_waits')
    } else {
      fail('Migrations applied in DB', report.error ?? 'One or more required objects missing. Run migrations.')
      if (report.execution_runs_has_status === false) results.push({ name: '  → execution_runs.status', passed: false, detail: '092 not applied' })
      if (report.user_preferences_unique_user_id === false) results.push({ name: '  → user_preferences(user_id) unique', passed: false, detail: '098 not applied' })
      if (report.try_acquire_run_leader_lease_exists === false) results.push({ name: '  → try_acquire_run_leader_lease', passed: false, detail: '096 not applied' })
      if (report.run_waits_exists === false) results.push({ name: '  → run_waits table', passed: false, detail: '101 not applied' })
      if (report.public_artifacts_exists === false) results.push({ name: '  → public_artifacts table', passed: false, detail: '106 not applied' })
      if (report.rate_limits_exists === false) results.push({ name: '  → rate_limits table', passed: false, detail: '108 not applied' })
      if (report.delegation_status_machine_exists === false) results.push({ name: '  → delegation_status_machine (approved_at, declined_at, goal_id, run_id)', passed: false, detail: '109 not applied' })
      if (report.operational_profiles_exists === false) results.push({ name: '  → operational_profiles table', passed: false, detail: '105 not applied' })
    }
  } catch (e: any) {
    fail('Migrations applied in DB', e?.message ?? 'Could not connect or run check (apply migration 099 first)')
  }
}

function checkRlsNote(): void {
  // We cannot verify RLS without DB; add a checklist item
  results.push({
    name: 'Supabase RLS (verify in dashboard)',
    passed: true,
    detail: 'Manually verify RLS enabled for key tables (e.g. goals, execution_runs, user_subscriptions)',
  })
}

function checkHealthRoute(): void {
  const route = join(process.cwd(), 'app', 'api', 'healthz', 'route.ts')
  if (existsSync(route)) pass('Health route', 'app/api/healthz/route.ts exists')
  else fail('Health route', 'app/api/healthz/route.ts not found')
}

function writeReport(): void {
  const { getOAuthRedirectUri } = require('../lib/connectors/oauth-redirect') as typeof import('../lib/connectors/oauth-redirect')
  const oauthRedirectComputed = getOAuthRedirectUri('google', null)

  const lines: string[] = [
    '# Production Environment Report',
    '',
    `Generated: ${new Date().toISOString()}`,
    '',
    '## OAuth redirect (computed)',
    '',
    `OAuth redirect computed as: ${oauthRedirectComputed ?? '(not set — set NEXT_PUBLIC_APP_URL or VERCEL_URL)'}`,
    '',
    '## Checklist',
    '',
  ]
  for (const r of results) {
    lines.push(`- ${r.passed ? '✅' : '❌'} **${r.name}**${r.detail ? ` — ${r.detail}` : ''}`)
  }
  const passed = results.filter((r) => r.passed).length
  const total = results.length
  lines.push('')
  lines.push('## Summary')
  lines.push('')
  lines.push(`**${passed}/${total}** checks passed.`)
  lines.push('')
  if (passed < total) {
    lines.push('Fix failed checks before deploying. Re-run: `npm run verify:prod-env`')
  }
  writeFileSync(REPORT_PATH, lines.join('\n'), 'utf-8')
  console.log('Wrote', REPORT_PATH)
}

async function main(): Promise<void> {
  checkRequiredEnv()
  checkNextPublic()
  checkStripeKeys()
  checkOAuthRedirect()
  checkSentry()
  checkSerpApi()
  checkMigrations()
  await checkMigrationsAppliedInDb()
  checkRlsNote()
  checkHealthRoute()
  writeReport()
  const failed = results.filter((r) => !r.passed).length
  process.exit(failed > 0 ? 1 : 0)
}

main()
