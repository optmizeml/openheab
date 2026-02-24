/**
 * Single source of truth for plan IDs and entitlements.
 * Maps Stripe price IDs (from env) to PlanId. Used by checkout, webhook, execution gate.
 */

export type PlanId = 'FREE' | 'PRO' | 'ELITE'

export interface PlanEntitlements {
  creditsPerMonth: number
  runsPerDay: number
  allowBrowser: boolean
  allowConnectors: boolean
  trialEligible: boolean
}

export const PLAN_ENTITLEMENTS: Record<PlanId, PlanEntitlements> = {
  FREE: {
    creditsPerMonth: 100,
    runsPerDay: 5,
    allowBrowser: false,
    allowConnectors: false,
    trialEligible: false,
  },
  PRO: {
    creditsPerMonth: 1000,
    runsPerDay: 50,
    allowBrowser: true,
    allowConnectors: true,
    trialEligible: true,
  },
  ELITE: {
    creditsPerMonth: 10000,
    runsPerDay: 9999,
    allowBrowser: true,
    allowConnectors: true,
    trialEligible: true,
  },
}

/** Normalize string to PlanId; default FREE */
export function toPlanId(s: string | null | undefined): PlanId {
  const u = (s ?? '').toUpperCase()
  if (u === 'PRO') return 'PRO'
  if (u === 'ELITE') return 'ELITE'
  return 'FREE'
}

/** DB stores lowercase; normalize for reads */
export function planIdForDb(planId: PlanId): string {
  return planId.toLowerCase()
}

/**
 * Get Stripe Price ID for a paid plan. Server-side only; from env.
 * Supports STRIPE_PRICE_PRO / STRIPE_PRICE_ELITE or STRIPE_PRO_PRICE_ID / STRIPE_ELITE_PRICE_ID
 */
export function getStripePriceId(planId: 'PRO' | 'ELITE'): string | null {
  if (planId === 'PRO') {
    return process.env.STRIPE_PRICE_PRO ?? process.env.STRIPE_PRO_PRICE_ID ?? null
  }
  return process.env.STRIPE_PRICE_ELITE ?? process.env.STRIPE_ELITE_PRICE_ID ?? null
}

/**
 * Map Stripe Price ID to PlanId. Used by webhook to set plan_id consistently.
 */
export function getPlanIdFromStripePriceId(priceId: string | null | undefined): 'free' | 'pro' | 'elite' {
  if (!priceId) return 'free'
  const pro = getStripePriceId('PRO')
  const elite = getStripePriceId('ELITE')
  if (pro && priceId === pro) return 'pro'
  if (elite && priceId === elite) return 'elite'
  return 'free'
}

export function getEntitlements(planId: PlanId): PlanEntitlements {
  return PLAN_ENTITLEMENTS[planId] ?? PLAN_ENTITLEMENTS.FREE
}
