/**
 * AUTONOMOUS OPERATOR CORE — LAYER 1: ACCESS ENGINE (LOGIN INTELLIGENCE)
 * Domain-aware authentication across auth families (SSO + subdomains).
 * 1) Attempt session reuse 2) If invalid → best known strategy 3) If unknown → explore 4) Classify 5) Record success
 */

import { createClient } from '@/lib/supabase/server'
import type { DomainAccessProfile, SessionVault, LoginStrategy } from './types'

export type SSOProvider = 'google' | 'microsoft' | 'okta' | 'auth0' | 'ping' | 'unknown'

const AUTH_FAMILY_DOMAINS: Record<string, string[]> = {
  google: ['accounts.google.com', 'mail.google.com', 'www.google.com'],
  microsoft: ['login.microsoftonline.com', 'login.live.com', 'outlook.office.com'],
  okta: ['okta.com', 'login.okta.com'],
  auth0: ['auth0.com', '*.auth0.com'],
  ping: ['pingidentity.com', '*.pingidentity.com'],
}

export interface AccessDecision {
  useSessionReuse: boolean
  sessionVaultId?: string
  strategyId?: string
  strategyType?: string
  exploreEntryPoints: boolean
  authFamilyKey?: string
  reason: string
  /** E1: If presence locked by other run, re-enqueue with delay */
  presenceLockedByOther?: boolean
}

/**
 * Normalize domain to auth family key (SSO + subdomains)
 */
export function normalizeDomainToAuthFamily(domain: string): string {
  const lower = domain.toLowerCase()
  for (const [family, domains] of Object.entries(AUTH_FAMILY_DOMAINS)) {
    if (domains.some((d) => lower === d || (d.startsWith('*.') && lower.endsWith(d.slice(1))))) return family
  }
  return lower.replace(/^www\./, '').split('.')[0] ?? lower
}

/**
 * Get related domains for an auth family (for strategy reuse across subdomains)
 */
export function getRelatedDomainsForAuthFamily(authFamilyKey: string): string[] {
  return AUTH_FAMILY_DOMAINS[authFamilyKey] ?? []
}

/**
 * Get or create domain access profile for user/domain (sets auth_family_key and related_domains)
 */
export async function getOrCreateDomainProfile(
  userId: string,
  domain: string
): Promise<DomainAccessProfile> {
  const supabase = await createClient()
  const { data: existing } = await supabase
    .from('domain_access_profiles')
    .select('*')
    .eq('user_id', userId)
    .eq('domain', domain)
    .single()

  if (existing) return mapProfile(existing)

  const authFamilyKey = normalizeDomainToAuthFamily(domain)
  const relatedDomains = getRelatedDomainsForAuthFamily(authFamilyKey).filter((d) => d !== domain)

  const { data: created } = await supabase
    .from('domain_access_profiles')
    .insert({
      user_id: userId,
      domain,
      auth_family_key: authFamilyKey,
      related_domains: relatedDomains,
    })
    .select()
    .single()
  if (!created) throw new Error('Failed to create domain access profile')
  return mapProfile(created)
}

/**
 * Decide access path: trusted device → cookies → explore. E1: If presence locked by other run, return presenceLockedByOther.
 */
export async function decideAccess(
  userId: string,
  domain: string,
  currentRunId?: string
): Promise<AccessDecision> {
  const supabase = await createClient()

  const authFamilyKey = normalizeDomainToAuthFamily(domain)
  let accessPath: 'trusted_device' | 'known_cookies' | 'explore_login' = 'explore_login'
  let presenceId: string | null = null
  try {
    const { getOrCreateIdentityPresence } = await import('./identity-presence')
    const presence = await getOrCreateIdentityPresence(userId, authFamilyKey, domain)
    presenceId = presence.id
    if (currentRunId) {
      const { isPresenceLockedByOther } = await import('./presence-locks')
      if (await isPresenceLockedByOther(presence.id, currentRunId)) {
        return {
          useSessionReuse: false,
          exploreEntryPoints: false,
          authFamilyKey,
          reason: 'Presence locked by another run; re-enqueue with delay',
          presenceLockedByOther: true,
        }
      }
    }
    const { getBestAccessPath, generateDeviceFingerprint } = await import('./device-memory')
    const fingerprint = generateDeviceFingerprint()
    accessPath = await getBestAccessPath(presence.id, fingerprint)
  } catch (e) {
    console.warn('Presence/device check failed:', e)
  }

  // 1) Attempt session reuse (prefer trusted device)
  const { data: vault } = await supabase
    .from('session_vaults')
    .select('*')
    .eq('user_id', userId)
    .eq('domain', domain)
    .order('last_validated_at', { ascending: false })
    .limit(1)
    .single()

  if (vault) {
    const validated = new Date(vault.last_validated_at)
    const expiry = vault.expiry_estimate ? new Date(vault.expiry_estimate) : null
    const now = new Date()
    const ageHours = (now.getTime() - validated.getTime()) / (1000 * 60 * 60)
    if (!expiry || now < expiry) {
      if (ageHours < 24 || accessPath === 'trusted_device') {
        return {
          useSessionReuse: true,
          sessionVaultId: vault.id,
          exploreEntryPoints: false,
          authFamilyKey,
          reason: accessPath === 'trusted_device' ? 'Valid session vault with trusted device' : 'Valid session vault within validity window',
        }
      }
    }
  }

  // 0) Portal blueprints (global) - SECTION 3: Use blueprints before exploration
  const targetState = {} as Record<string, unknown>
  const goalType = (targetState.goalType as string) ?? 'custom'
  const { resolvePortalBlueprint } = await import('./portal-blueprint-resolver')
  const blueprintRes = await resolvePortalBlueprint(domain, goalType)
  if (blueprintRes.useBlueprint && blueprintRes.route && blueprintRes.blueprint) {
    if (currentRunId) {
      const supabaseClient = await createClient()
      const { data: runMeta } = await supabaseClient
        .from('execution_runs')
        .select('metadata')
        .eq('id', currentRunId)
        .single()
      const existingMeta = (runMeta as any)?.metadata ?? {}
      await supabaseClient
        .from('execution_runs')
        .update({
          metadata: {
            ...existingMeta,
            blueprintId: blueprintRes.blueprint.id,
            goalType,
            blueprintVersion: blueprintRes.blueprint.version,
          },
        })
        .eq('id', currentRunId)
    }
    return {
      useSessionReuse: false,
      exploreEntryPoints: false,
      authFamilyKey: blueprintRes.blueprint.authFamilyKey,
      reason: blueprintRes.reason,
    }
  }

  // 1) Best known strategy (this domain, same auth family, or auth family graph)
  const profile = await getOrCreateDomainProfile(userId, domain)
  const domainFingerprint = hashDomainFingerprint(domain)

  let strategies = await supabase
    .from('login_strategies')
    .select('*')
    .eq('domain_access_profile_id', profile.id)
    .order('success_rate', { ascending: false })
    .order('last_used', { ascending: false, nullsFirst: false })
    .limit(5)
    .then((r) => r.data ?? [])

  if (strategies.length === 0 && profile.authFamilyKey) {
    const { data: familyProfiles } = await supabase
      .from('domain_access_profiles')
      .select('id')
      .eq('user_id', userId)
      .eq('auth_family_key', profile.authFamilyKey)
      .neq('id', profile.id)
    const ids = (familyProfiles ?? []).map((p: any) => p.id)
    if (ids.length > 0) {
      const { data: familyStrategies } = await supabase
        .from('login_strategies')
        .select('*')
        .in('domain_access_profile_id', ids)
        .order('success_rate', { ascending: false })
        .limit(5)
      strategies = familyStrategies ?? []
    }

    if (strategies.length === 0) {
      const { data: graph } = await supabase
        .from('auth_family_graph')
        .select('related_domain_fingerprint')
        .eq('auth_family_key', profile.authFamilyKey)
        .gte('confidence', 0.6)
      const relatedFps = (graph ?? []).map((g: any) => g.related_domain_fingerprint)
      if (relatedFps.length > 0) {
        const { data: relatedSurfaces } = await supabase
          .from('auth_surfaces')
          .select('id')
          .in('domain_fingerprint', relatedFps)
        const surfaceIds = (relatedSurfaces ?? []).map((s: any) => s.id)
        if (surfaceIds.length > 0) {
          const { data: relatedEntryPoints } = await supabase
            .from('auth_entry_points')
            .select('*')
            .in('auth_surface_id', surfaceIds)
            .order('success_rate', { ascending: false })
            .limit(3)
          if (relatedEntryPoints && relatedEntryPoints.length > 0) {
            return {
              useSessionReuse: false,
              exploreEntryPoints: true,
              authFamilyKey: profile.authFamilyKey,
              reason: `Using entry points from related domain in auth family graph`,
            }
          }
        }
      }
    }
  }

  if (strategies.length > 0) {
    const best = strategies[0]
    return {
      useSessionReuse: false,
      strategyId: best.id,
      strategyType: best.strategy_type,
      exploreEntryPoints: false,
      authFamilyKey: profile.authFamilyKey,
      reason: `Best known strategy: ${best.strategy_type} (success rate ${best.success_rate})`,
    }
  }

  const { getAuthPlaybook } = await import('./auth-playbooks')
  const playbook = await getAuthPlaybook(authFamilyKey, domainFingerprint)
  if (playbook && playbook.entryPoints.length > 0) {
    return {
      useSessionReuse: false,
      exploreEntryPoints: true,
      authFamilyKey,
      reason: `Using auth playbook with ${playbook.entryPoints.length} entry points`,
    }
  }

  // 3) Unknown → explore entry points (caller runs exploration, detects SSO, records result)
  return {
    useSessionReuse: false,
    exploreEntryPoints: true,
    authFamilyKey: profile.authFamilyKey,
    reason: 'No known strategy; explore login entry points and detect SSO',
  }
}

function hashDomainFingerprint(domain: string): string {
  const normalized = domain.toLowerCase().replace(/^www\./, '').trim()
  if (normalized.length === 0) return ''
  let h = 0
  for (let i = 0; i < normalized.length; i++) {
    h = (h << 5) - h + normalized.charCodeAt(i)
    h |= 0
  }
  return Math.abs(h).toString(36)
}

/**
 * Record successful login strategy for domain
 */
export async function recordSuccessfulStrategy(
  userId: string,
  domain: string,
  strategyId: string,
  strategyType: string,
  steps: unknown[]
): Promise<void> {
  const supabase = await createClient()
  const profile = await getOrCreateDomainProfile(userId, domain)

  await supabase
    .from('login_strategies')
    .upsert(
      {
        id: strategyId,
        domain_access_profile_id: profile.id,
        strategy_type: strategyType,
        steps,
        last_used: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    )

  const { data: strat } = await supabase
    .from('login_strategies')
    .select('success_rate')
    .eq('id', strategyId)
    .single()
  const rate = strat?.success_rate ?? 0
  const newRate = Math.min(1, rate * 0.95 + 0.1)
  await supabase
    .from('login_strategies')
    .update({ success_rate: newRate, last_used: new Date().toISOString() })
    .eq('id', strategyId)

  await supabase
    .from('domain_access_profiles')
    .update({
      last_success_strategy_id: strategyId,
      updated_at: new Date().toISOString(),
    })
    .eq('id', profile.id)
}

/**
 * Record failure pattern for domain (avoid repeating)
 */
export async function recordFailurePattern(
  userId: string,
  domain: string,
  pattern: Record<string, unknown>
): Promise<void> {
  const supabase = await createClient()
  const profile = await getOrCreateDomainProfile(userId, domain)
  const { data: row } = await supabase
    .from('domain_access_profiles')
    .select('failure_patterns')
    .eq('id', profile.id)
    .single()
  const patterns = (row?.failure_patterns as unknown[]) || []
  patterns.push({ ...pattern, at: new Date().toISOString() })
  await supabase
    .from('domain_access_profiles')
    .update({ failure_patterns: patterns.slice(-50), updated_at: new Date().toISOString() })
    .eq('id', profile.id)
}

/**
 * Record exploration result when login wall is hit: SSO provider and chosen strategy
 */
export async function recordExplorationResult(
  userId: string,
  domain: string,
  result: { ssoProvider?: SSOProvider; entryPoints?: string[]; chosenStrategyType?: string; success: boolean }
): Promise<void> {
  const supabase = await createClient()
  const profile = await getOrCreateDomainProfile(userId, domain)
  const updates: Record<string, unknown> = {
    known_entry_points: result.entryPoints ?? profile.knownEntryPoints,
    updated_at: new Date().toISOString(),
  }
  if (result.ssoProvider && result.ssoProvider !== 'unknown') {
    const seen = profile.loginMethodsSeen ?? []
    if (!seen.includes(result.ssoProvider)) updates.login_methods_seen = [...seen, result.ssoProvider]
  }
  await supabase.from('domain_access_profiles').update(updates).eq('id', profile.id)
  if (result.success && result.chosenStrategyType) {
    const { data: strat } = await supabase
      .from('login_strategies')
      .select('id')
      .eq('domain_access_profile_id', profile.id)
      .eq('strategy_type', result.chosenStrategyType)
      .limit(1)
      .single()
    if (strat) {
      await supabase
        .from('domain_access_profiles')
        .update({ last_success_strategy_id: strat.id, updated_at: new Date().toISOString() })
        .eq('id', profile.id)
    }
  }
}

function mapProfile(row: any): DomainAccessProfile {
  return {
    id: row.id,
    userId: row.user_id,
    domain: row.domain,
    authFamilyKey: row.auth_family_key,
    relatedDomains: row.related_domains ?? [],
    loginMethodsSeen: row.login_methods_seen ?? [],
    knownEntryPoints: row.known_entry_points ?? [],
    sessionValidityPattern: row.session_validity_pattern ?? {},
    mfaTypesSeen: row.mfa_types_seen ?? [],
    lastSuccessStrategyId: row.last_success_strategy_id,
    failurePatterns: row.failure_patterns ?? [],
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}
