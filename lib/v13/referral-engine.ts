/**
 * V13 — Solo Referral Engine
 * Deterministic referral code per org. Track visit, signup, activation.
 * No PII exposed. Does not modify execution, Guardian, or rollout.
 */

import { createHash } from 'crypto'
import { createServiceClient } from '@/lib/supabase/service'

const CODE_LENGTH = 10

function hash(s: string): string {
  return createHash('sha256').update(s).digest('hex')
}

function orgIdHash(orgId: string): string {
  return hash(orgId).slice(0, 16)
}

/**
 * Deterministic referral code for an org (derived from orgId hash).
 */
export function getReferralCode(organizationId: string): string {
  const h = hash(organizationId)
  return h.slice(0, CODE_LENGTH)
}

/**
 * Public referral link for the org.
 */
export function getReferralLink(organizationId: string, baseUrl: string): string {
  const code = getReferralCode(organizationId)
  const url = new URL('/public/landing', baseUrl)
  url.searchParams.set('ref', code)
  return url.toString()
}

export interface ReferralStats {
  total_referrals: number
  activated_referrals: number
}

/**
 * Get referral stats for org. No PII.
 */
export async function getReferralStats(organizationId: string): Promise<ReferralStats> {
  const service = createServiceClient()
  const oHash = orgIdHash(organizationId)
  const sevenDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()

  let total: number | null = 0
  let activated: number | null = 0
  try {
    const r1 = await service
      .from('growth_events')
      .select('id', { count: 'exact', head: true })
      .eq('org_id_hash', oHash)
      .in('event_type', ['referral_visit', 'referral_signup', 'referral_activation'])
      .gte('created_at', sevenDaysAgo)
    total = r1.count
  } catch {
    total = 0
  }
  try {
    const r2 = await service
      .from('growth_events')
      .select('id', { count: 'exact', head: true })
      .eq('org_id_hash', oHash)
      .eq('event_type', 'referral_activation')
      .gte('created_at', sevenDaysAgo)
    activated = r2.count
  } catch {
    activated = 0
  }

  return {
    total_referrals: total ?? 0,
    activated_referrals: activated ?? 0,
  }
}

/**
 * Ensure referral code is registered for org (call when exposing link or stats).
 */
export async function ensureReferralCodeRegistered(organizationId: string): Promise<string> {
  const service = createServiceClient()
  const code = getReferralCode(organizationId)
  const oHash = orgIdHash(organizationId)
  try {
    await service
      .from('v13_referral_code_owners')
      .upsert({ referral_code: code, org_id_hash: oHash }, { onConflict: 'referral_code' })
  } catch {
    // Best-effort; ignore
  }
  return code
}

/**
 * Record referral_visit (call when landing is hit with ?ref=). Attributes to referrer via v13_referral_code_owners.
 */
export async function recordReferralVisit(referralCode: string): Promise<void> {
  const service = createServiceClient()
  let row: { org_id_hash?: string } | null = null
  try {
    const res = await service
      .from('v13_referral_code_owners')
      .select('org_id_hash')
      .eq('referral_code', referralCode)
      .maybeSingle()
    row = res.data as { org_id_hash?: string } | null
  } catch {
    // use null
  }
  const oHash = row?.org_id_hash
  if (!oHash) return
  try {
    await service
      .from('growth_events')
      .insert({
        org_id_hash: oHash,
        event_type: 'referral_visit',
        created_at: new Date().toISOString(),
      })
  } catch {
    // Best-effort; ignore
  }
}

/** Record referral_signup for the referrer org (use when new user signs up with ref=code). */
export async function recordReferralSignup(referralCode: string): Promise<void> {
  const service = createServiceClient()
  let row: { org_id_hash?: string } | null = null
  try {
    const res = await service
      .from('v13_referral_code_owners')
      .select('org_id_hash')
      .eq('referral_code', referralCode)
      .maybeSingle()
    row = res.data as { org_id_hash?: string } | null
  } catch {
    // use null
  }
  const oHash = row?.org_id_hash
  if (!oHash) return
  try {
    await service
      .from('growth_events')
      .insert({
        org_id_hash: oHash,
        event_type: 'referral_signup',
        created_at: new Date().toISOString(),
      })
  } catch {
    // Best-effort; ignore
  }
}

/** Record referral_activation for the referrer org (use when referred user's first command succeeds). */
export async function recordReferralActivation(referralCode: string): Promise<void> {
  const service = createServiceClient()
  let row: { org_id_hash?: string } | null = null
  try {
    const res = await service
      .from('v13_referral_code_owners')
      .select('org_id_hash')
      .eq('referral_code', referralCode)
      .maybeSingle()
    row = res.data as { org_id_hash?: string } | null
  } catch {
    // use null
  }
  const oHash = row?.org_id_hash
  if (!oHash) return
  try {
    await service
      .from('growth_events')
      .insert({
        org_id_hash: oHash,
        event_type: 'referral_activation',
        created_at: new Date().toISOString(),
      })
  } catch {
    // Best-effort; ignore
  }
}
