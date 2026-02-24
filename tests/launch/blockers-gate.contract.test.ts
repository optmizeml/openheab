/**
 * Launch blockers gate contract: script exits non-zero when required pieces missing.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { spawnSync } from 'child_process'
import { join } from 'path'

const origEnv = { ...process.env }

describe('Launch blockers gate contract', () => {
  afterEach(() => {
    process.env = { ...origEnv }
  })

  it('assert-launch-blockers-green exits 1 when STRIPE_SECRET_KEY placeholder', () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_your-placeholder'
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_valid_secret_at_least_20_chars'
    process.env.NEXT_PUBLIC_APP_URL = 'https://app.example.com'
    process.env.STRIPE_PRICE_PRO = 'price_pro_123'
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://x.supabase.co'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key'

    const r = spawnSync('npx', ['tsx', join(process.cwd(), 'scripts/assert-launch-blockers-green.ts')], {
      encoding: 'utf-8',
      cwd: process.cwd(),
    })
    expect(r.status).not.toBe(0)
  })

  it('assert-launch-blockers-green exits 1 when STRIPE_PRICE_PRO and STRIPE_PRICE_ELITE both unset', () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_abc123'
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_valid_secret_at_least_20_chars'
    process.env.NEXT_PUBLIC_APP_URL = 'https://app.example.com'
    delete process.env.STRIPE_PRICE_PRO
    delete process.env.STRIPE_PRO_PRICE_ID
    delete process.env.STRIPE_PRICE_ELITE
    delete process.env.STRIPE_ELITE_PRICE_ID

    const r = spawnSync('npx', ['tsx', join(process.cwd(), 'scripts/assert-launch-blockers-green.ts')], {
      encoding: 'utf-8',
      cwd: process.cwd(),
    })
    expect(r.status).not.toBe(0)
  })

  it('assert-launch-blockers-green runs verify-prod-env (migrations check)', async () => {
    const fs = await import('fs')
    const src = fs.readFileSync(join(process.cwd(), 'scripts/assert-launch-blockers-green.ts'), 'utf-8')
    expect(src).toContain('verify-prod-env')
    expect(src).toContain('spawnSync')
  })
})
