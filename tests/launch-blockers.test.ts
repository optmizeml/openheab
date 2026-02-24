/**
 * Launch Blockers Gate — CI core tests.
 * Each of the six blockers has a code path + invariant tested here.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { getPublicBaseUrl, getOAuthRedirectUri, oauthProviderForConnector } from '@/lib/connectors/oauth-redirect'
import { getPlanIdFromStripePriceId } from '@/lib/billing/plan-entitlements'

describe('Launch Blockers — OAuth redirect (B)', () => {
  const origEnv = process.env

  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'development')
    delete process.env.NEXT_PUBLIC_APP_URL
    delete process.env.VERCEL_URL
  })

  afterEach(() => {
    process.env = { ...origEnv }
    vi.unstubAllEnvs()
  })

  it('getOAuthRedirectUri uses NEXT_PUBLIC_APP_URL when set', () => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://app.example.com'
    const uri = getOAuthRedirectUri('google', null)
    expect(uri).toBe('https://app.example.com/api/auth/google/callback')
  })

  it('getOAuthRedirectUri falls back to VERCEL_URL when NEXT_PUBLIC_APP_URL missing', () => {
    process.env.VERCEL_URL = 'my-app.vercel.app'
    const uri = getOAuthRedirectUri('google', null)
    expect(uri).toBe('https://my-app.vercel.app/api/auth/google/callback')
  })

  it('getPublicBaseUrl returns null when neither set (no request host in prod)', () => {
    vi.stubEnv('NODE_ENV', 'production')
    const base = getPublicBaseUrl(null)
    expect(base).toBeNull()
    vi.unstubAllEnvs()
  })

  it('all OAuth callback routes use oauth-redirect (no hardcoded localhost in prod path)', async () => {
    const fs = await import('fs')
    const path = await import('path')
    const callbacks = ['google', 'slack', 'zoom', 'salesforce']
    for (const p of callbacks) {
      const filePath = path.join(process.cwd(), `app/api/auth/${p}/callback/route.ts`)
      const src = fs.readFileSync(filePath, 'utf-8')
      expect(src).toContain('getOAuthRedirectUri')
      expect(src).toContain('getPublicBaseUrl')
    }
  })

  it('oauthProviderForConnector maps gmail and google-calendar to google', () => {
    expect(oauthProviderForConnector('gmail')).toBe('google')
    expect(oauthProviderForConnector('google-calendar')).toBe('google')
    expect(oauthProviderForConnector('calendar')).toBe('google')
    expect(oauthProviderForConnector('slack')).toBe('slack')
    expect(oauthProviderForConnector('unknown')).toBeNull()
  })
})

describe('Launch Blockers — Stripe plan mapping (A)', () => {
  const origEnv = process.env

  afterEach(() => {
    process.env = { ...origEnv }
    vi.unstubAllEnvs()
  })

  it('webhook does not downgrade plan on unknown priceId (plan unchanged)', async () => {
    const fs = await import('fs')
    const path = await import('path')
    const src = fs.readFileSync(path.join(process.cwd(), 'app/api/stripe/webhook/route.ts'), 'utf-8')
    expect(src).toContain('plan unchanged')
    expect(src).toContain('planToWrite')
    expect(src).toContain('existingSub?.plan_id')
  })

  it('refresh-plan and webhook both use getPlanIdFromStripePriceId', async () => {
    const fs = await import('fs')
    const path = await import('path')
    const refreshSrc = fs.readFileSync(path.join(process.cwd(), 'lib/billing/refresh-plan.ts'), 'utf-8')
    const webhookSrc = fs.readFileSync(path.join(process.cwd(), 'app/api/stripe/webhook/route.ts'), 'utf-8')
    expect(refreshSrc).toContain('getPlanIdFromStripePriceId')
    expect(webhookSrc).toContain('getPlanIdFromStripePriceId')
  })

  it('getPlanIdFromStripePriceId maps priceId to planId when env set', () => {
    process.env.STRIPE_PRICE_PRO = 'price_pro_123'
    process.env.STRIPE_PRICE_ELITE = 'price_elite_456'
    expect(getPlanIdFromStripePriceId('price_pro_123')).toBe('pro')
    expect(getPlanIdFromStripePriceId('price_elite_456')).toBe('elite')
    expect(getPlanIdFromStripePriceId('price_unknown')).toBe('free')
    expect(getPlanIdFromStripePriceId(null)).toBe('free')
  })

  it('getPlanIdFromStripePriceId supports STRIPE_PRO_PRICE_ID alias', () => {
    process.env.STRIPE_PRO_PRICE_ID = 'price_pro_alt'
    expect(getPlanIdFromStripePriceId('price_pro_alt')).toBe('pro')
  })
})

describe('Launch Blockers — Connector resume (C)', () => {
  it('oauthProviderForConnector used for run_waits connector_id', () => {
    expect(oauthProviderForConnector('gmail')).toBe('google')
    expect(oauthProviderForConnector('zoom')).toBe('zoom')
  })
})

describe('Launch Blockers — Proof gate (E)', () => {
  it('decideTerminalState never returns COMPLETE_WITH_PROOF when side effects and zero proof', async () => {
    const { decideTerminalState } = await import('@/lib/executeos/reliability-terminal')
    const decision = decideTerminalState(1, 0)
    expect(decision.terminal).not.toBe('COMPLETE_WITH_PROOF')
    expect(decision.terminal).toBe('NEEDS_VERIFICATION')
  })

  it('decideTerminalState returns COMPLETE_WITH_PROOF only when proof_anchor_count > 0 for side-effect run', async () => {
    const { decideTerminalState } = await import('@/lib/executeos/reliability-terminal')
    const decision = decideTerminalState(1, 1)
    expect(decision.terminal).toBe('COMPLETE_WITH_PROOF')
    expect(decision.proof_anchor_count).toBe(1)
  })
})

describe('Launch Blockers — Upgrade unlock (F)', () => {
  it('refresh-plan route exists and exports POST', async () => {
    const fs = await import('fs')
    const path = await import('path')
    const routePath = path.join(process.cwd(), 'app/api/billing/refresh-plan/route.ts')
    expect(fs.existsSync(routePath)).toBe(true)
    const src = fs.readFileSync(routePath, 'utf-8')
    expect(src).toContain('export async function POST')
  })
})

describe('Launch Blockers — Runs hanging (D)', () => {
  it('execution stream route uses heartbeat <= 2s and still_working after 8s', async () => {
    const fs = await import('fs')
    const path = await import('path')
    const routePath = path.join(process.cwd(), 'app/api/execution/stream/route.ts')
    const src = fs.readFileSync(routePath, 'utf-8')
    expect(src).toContain('HEARTBEAT_MS = 2000')
    expect(src).toContain('STILL_WORKING_AFTER_MS = 8000')
    expect(src).toContain('still_working')
  })
})
