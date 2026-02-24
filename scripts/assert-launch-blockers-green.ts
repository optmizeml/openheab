#!/usr/bin/env tsx
/**
 * Launch Blockers Gate: fail fast if any launch blocker could still occur.
 * Runs verify-prod-env (DB migrations) and env checks. Exit 1 with actionable output.
 */

import { spawnSync } from 'child_process'

const BAD_STRIPE = ['sk_live_your-', 'sk_test_your-', 'whsec_your-', 'whsec_placeholder']

function main() {
  const errors: string[] = []

  // 1) verify-prod-env (includes DB applied migrations)
  const verify = spawnSync('npx', ['tsx', 'scripts/verify-prod-env.ts'], {
    encoding: 'utf-8',
    cwd: process.cwd(),
  })
  if (verify.status !== 0) {
    errors.push('verify-prod-env FAILED (migrations or env). Run: npm run verify:prod-env')
    console.error(verify.stdout?.slice(-800) || verify.stderr?.slice(-800))
  }

  // 2) Stripe
  const secret = process.env.STRIPE_SECRET_KEY || ''
  const webhook = process.env.STRIPE_WEBHOOK_SECRET || ''
  if (!secret || BAD_STRIPE.some((p) => secret.startsWith(p))) {
    errors.push('Set STRIPE_SECRET_KEY (no placeholders).')
  }
  if (!webhook || webhook.length < 20 || BAD_STRIPE.some((p) => webhook.startsWith(p))) {
    errors.push('Set STRIPE_WEBHOOK_SECRET (no placeholders).')
  }

  // 3) OAuth base URL (prod)
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || '').trim().replace(/\/$/, '')
  if (process.env.NODE_ENV === 'production' || process.env.LAUNCH === '1') {
    if (!appUrl) errors.push('Set NEXT_PUBLIC_APP_URL in production/launch.')
    else if (!appUrl.startsWith('https://') || appUrl.includes('localhost')) {
      errors.push('NEXT_PUBLIC_APP_URL must be https and non-localhost.')
    }
  }

  // 4) Plan mapping (webhook/refresh-plan)
  const hasPro = !!(process.env.STRIPE_PRICE_PRO || process.env.STRIPE_PRO_PRICE_ID)
  const hasElite = !!(process.env.STRIPE_PRICE_ELITE || process.env.STRIPE_ELITE_PRICE_ID)
  if (!hasPro && !hasElite) {
    errors.push('Set STRIPE_PRICE_PRO (or STRIPE_PRO_PRICE_ID) and/or STRIPE_PRICE_ELITE for plan mapping.')
  }

  if (errors.length > 0) {
    errors.forEach((e) => console.error(e))
    process.exit(1)
  }
}

main()
