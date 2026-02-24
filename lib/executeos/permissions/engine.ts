/**
 * Universal Permission Engine
 * 
 * Canonical permission system for "act-as-user" digital operator.
 * Evaluates permissions BEFORE any external action is executed.
 * 
 * Permission Primitives:
 * - READ: Read data from provider (emails, calendar, files)
 * - WRITE: Create/update data (drafts, calendar events, files)
 * - SEND: Send messages (emails, Slack, etc.)
 * - SUBMIT: Submit forms, applications, posts
 * - PAY: Process payments, purchases
 * - ADMIN: Administrative actions (delete accounts, change settings)
 * 
 * Scope Model:
 * - service: Provider/service name (gmail, slack, notion)
 * - account: Specific account identifier
 * - workspace: Workspace/team identifier
 * - thread: Conversation/thread identifier
 * - task: Task/goal identifier
 * - timeWindow: Time-based restrictions
 * - rateLimits: Rate limiting constraints
 */

import { createClient } from '@/lib/supabase/server'

export type PermissionPrimitive = 'READ' | 'WRITE' | 'SEND' | 'SUBMIT' | 'PAY' | 'ADMIN'

export type PermissionPreset = 'minimal' | 'recommended' | 'power'

export interface PermissionScope {
  service?: string
  account?: string
  workspace?: string
  thread?: string
  task?: string
  timeWindow?: {
    start?: string // ISO time
    end?: string // ISO time
    daysOfWeek?: number[] // 0-6, Sunday = 0
  }
  rateLimits?: {
    maxPerHour?: number
    maxPerDay?: number
    maxPerMonth?: number
  }
}

export interface PermissionGrant {
  id: string
  identityId: string
  provider: string
  permission: PermissionPrimitive
  scope: PermissionScope
  expiresAt?: string
  rateLimit?: {
    maxPerHour?: number
    maxPerDay?: number
    maxPerMonth?: number
  }
  grantedBy: 'user' | 'preset' | 'system' | 'admin'
  presetName?: PermissionPreset
  isTemporary: boolean
  createdAt: string
  revokedAt?: string
}

export interface PermissionCheckResult {
  allowed: boolean
  reason?: string
  grantId?: string
  requiresApproval?: boolean
  rateLimitExceeded?: boolean
}

/**
 * Permission presets configuration
 */
export const PERMISSION_PRESETS: Record<PermissionPreset, {
  description: string
  grants: Array<{
    provider: string
    permission: PermissionPrimitive
    scope?: Partial<PermissionScope>
  }>
}> = {
  minimal: {
    description: 'Safe, read-only access. No execution without explicit approval.',
    grants: [
      { provider: 'gmail', permission: 'READ' },
      { provider: 'calendar', permission: 'READ' },
      { provider: 'slack', permission: 'READ' },
    ],
  },
  recommended: {
    description: 'Default preset. Allows common actions with approval for risky operations.',
    grants: [
      { provider: 'gmail', permission: 'READ' },
      { provider: 'gmail', permission: 'WRITE' }, // Drafts
      { provider: 'gmail', permission: 'SEND', scope: { rateLimits: { maxPerDay: 10 } } },
      { provider: 'calendar', permission: 'READ' },
      { provider: 'calendar', permission: 'WRITE' },
      { provider: 'slack', permission: 'READ' },
      { provider: 'slack', permission: 'WRITE' },
      { provider: 'notion', permission: 'READ' },
      { provider: 'notion', permission: 'WRITE' },
    ],
  },
  power: {
    description: 'Advanced preset. Allows most actions with minimal approval. Use with caution.',
    grants: [
      { provider: 'gmail', permission: 'READ' },
      { provider: 'gmail', permission: 'WRITE' },
      { provider: 'gmail', permission: 'SEND', scope: { rateLimits: { maxPerDay: 50 } } },
      { provider: 'calendar', permission: 'READ' },
      { provider: 'calendar', permission: 'WRITE' },
      { provider: 'slack', permission: 'READ' },
      { provider: 'slack', permission: 'WRITE' },
      { provider: 'slack', permission: 'SEND' },
      { provider: 'notion', permission: 'READ' },
      { provider: 'notion', permission: 'WRITE' },
      { provider: 'browser', permission: 'READ' },
      { provider: 'browser', permission: 'SUBMIT', scope: { rateLimits: { maxPerDay: 20 } } },
    ],
  },
}

/**
 * Check if a permission is granted for an identity
 */
export async function checkPermission(
  identityId: string,
  provider: string,
  permission: PermissionPrimitive,
  scope?: Partial<PermissionScope>
): Promise<PermissionCheckResult> {
  const supabase = await createClient()

  // Build scope context for matching
  const scopeContext = scope || {}

  // Query active grants
  const { data: grants, error } = await supabase
    .from('permissions_grants')
    .select('*')
    .eq('identity_id', identityId)
    .eq('provider', provider)
    .eq('permission', permission)
    .is('revoked_at', null)
    .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)

  if (error) {
    console.error('[PermissionEngine] Error checking permission:', error)
    return { allowed: false, reason: 'Database error checking permissions' }
  }

  if (!grants || grants.length === 0) {
    return { allowed: false, reason: `No ${permission} permission granted for ${provider}` }
  }

  // Check scope matching
  for (const grant of grants) {
    const grantScope = grant.scope_json as PermissionScope

    // Check if scope matches (exact match or grant scope contains requested scope)
    if (scopeMatches(grantScope, scopeContext)) {
      // Check rate limits if applicable
      const rateLimitCheck = await checkRateLimit(grant, provider, permission)
      if (!rateLimitCheck.allowed) {
        return {
          allowed: false,
          reason: rateLimitCheck.reason,
          rateLimitExceeded: true,
        }
      }

      // Check if requires approval (for risky permissions)
      const requiresApproval = shouldRequireApproval(permission, grantScope)

      return {
        allowed: true,
        grantId: grant.id,
        requiresApproval,
      }
    }
  }

  return {
    allowed: false,
    reason: `Permission granted but scope does not match. Requested: ${JSON.stringify(scopeContext)}`,
  }
}

/**
 * Check if scope matches (grant scope must contain or match requested scope)
 */
function scopeMatches(grantScope: PermissionScope, requestedScope: Partial<PermissionScope>): boolean {
  // If grant has no specific scope, it matches everything
  if (!grantScope || Object.keys(grantScope).length === 0) {
    return true
  }

  // If requested scope is empty, it matches any grant
  if (!requestedScope || Object.keys(requestedScope).length === 0) {
    return true
  }

  // Check service match
  if (requestedScope.service && grantScope.service && grantScope.service !== requestedScope.service) {
    return false
  }

  // Check account match
  if (requestedScope.account && grantScope.account && grantScope.account !== requestedScope.account) {
    return false
  }

  // Check workspace match
  if (requestedScope.workspace && grantScope.workspace && grantScope.workspace !== requestedScope.workspace) {
    return false
  }

  // Check thread match
  if (requestedScope.thread && grantScope.thread && grantScope.thread !== requestedScope.thread) {
    return false
  }

  // Check task match
  if (requestedScope.task && grantScope.task && grantScope.task !== requestedScope.task) {
    return false
  }

  // Check time window
  if (requestedScope.timeWindow && grantScope.timeWindow) {
    const now = new Date()
    const grantStart = grantScope.timeWindow.start ? new Date(grantScope.timeWindow.start) : null
    const grantEnd = grantScope.timeWindow.end ? new Date(grantScope.timeWindow.end) : null

    if (grantStart && now < grantStart) {
      return false
    }
    if (grantEnd && now > grantEnd) {
      return false
    }

    if (grantScope.timeWindow.daysOfWeek && grantScope.timeWindow.daysOfWeek.length > 0) {
      const currentDay = now.getDay()
      if (!grantScope.timeWindow.daysOfWeek.includes(currentDay)) {
        return false
      }
    }
  }

  return true
}

/**
 * Check rate limits for a grant
 */
async function checkRateLimit(
  grant: any,
  provider: string,
  permission: PermissionPrimitive
): Promise<{ allowed: boolean; reason?: string }> {
  const rateLimit = grant.rate_limit_json as { maxPerHour?: number; maxPerDay?: number; maxPerMonth?: number }
  if (!rateLimit || Object.keys(rateLimit).length === 0) {
    return { allowed: true }
  }

  const supabase = await createClient()

  // Check execution_proofs for recent executions
  const now = new Date()
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000)
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  const oneMonthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

  // Get identity_id from grant
  const { data: identity } = await supabase
    .from('identities')
    .select('id')
    .eq('id', grant.identity_id)
    .single()

  if (!identity) {
    return { allowed: false, reason: 'Identity not found' }
  }

  // Count executions in time windows
  if (rateLimit.maxPerHour) {
    const { count: hourCount } = await supabase
      .from('execution_proofs')
      .select('*', { count: 'exact', head: true })
      .eq('identity_id', grant.identity_id)
      .eq('provider', provider)
      .gte('created_at', oneHourAgo.toISOString())

    if (hourCount && hourCount >= rateLimit.maxPerHour) {
      return { allowed: false, reason: `Rate limit exceeded: ${rateLimit.maxPerHour} per hour` }
    }
  }

  if (rateLimit.maxPerDay) {
    const { count: dayCount } = await supabase
      .from('execution_proofs')
      .select('*', { count: 'exact', head: true })
      .eq('identity_id', grant.identity_id)
      .eq('provider', provider)
      .gte('created_at', oneDayAgo.toISOString())

    if (dayCount && dayCount >= rateLimit.maxPerDay) {
      return { allowed: false, reason: `Rate limit exceeded: ${rateLimit.maxPerDay} per day` }
    }
  }

  if (rateLimit.maxPerMonth) {
    const { count: monthCount } = await supabase
      .from('execution_proofs')
      .select('*', { count: 'exact', head: true })
      .eq('identity_id', grant.identity_id)
      .eq('provider', provider)
      .gte('created_at', oneMonthAgo.toISOString())

    if (monthCount && monthCount >= rateLimit.maxPerMonth) {
      return { allowed: false, reason: `Rate limit exceeded: ${rateLimit.maxPerMonth} per month` }
    }
  }

  return { allowed: true }
}

/**
 * Determine if a permission requires approval based on risk level
 */
function shouldRequireApproval(permission: PermissionPrimitive, scope?: PermissionScope): boolean {
  // High-risk permissions always require approval unless explicitly granted
  if (permission === 'PAY' || permission === 'ADMIN') {
    return true
  }

  // SEND and SUBMIT may require approval depending on scope
  if (permission === 'SEND' || permission === 'SUBMIT') {
    // If no rate limits, require approval for safety
    if (!scope?.rateLimits || Object.keys(scope.rateLimits).length === 0) {
      return true
    }
  }

  return false
}

/**
 * Grant a permission to an identity
 */
export async function grantPermission(
  identityId: string,
  provider: string,
  permission: PermissionPrimitive,
  scope?: Partial<PermissionScope>,
  options?: {
    expiresAt?: string
    rateLimit?: { maxPerHour?: number; maxPerDay?: number; maxPerMonth?: number }
    isTemporary?: boolean
    presetName?: PermissionPreset
  }
): Promise<{ success: boolean; grantId?: string; error?: string }> {
  const supabase = await createClient()

  const { data: grant, error } = await supabase
    .from('permissions_grants')
    .insert({
      identity_id: identityId,
      provider,
      permission,
      scope_json: scope || {},
      expires_at: options?.expiresAt || null,
      rate_limit_json: options?.rateLimit || {},
      is_temporary: options?.isTemporary || false,
      preset_name: options?.presetName || null,
      granted_by: options?.presetName ? 'preset' : 'user',
    })
    .select()
    .single()

  if (error) {
    console.error('[PermissionEngine] Error granting permission:', error)
    return { success: false, error: error.message }
  }

  return { success: true, grantId: grant.id }
}

/**
 * Apply a permission preset to an identity
 */
export async function applyPreset(
  identityId: string,
  preset: PermissionPreset
): Promise<{ success: boolean; grantsCreated: number; errors: string[] }> {
  const presetConfig = PERMISSION_PRESETS[preset]
  const errors: string[] = []
  let grantsCreated = 0

  for (const grantConfig of presetConfig.grants) {
    const result = await grantPermission(
      identityId,
      grantConfig.provider,
      grantConfig.permission,
      grantConfig.scope,
      { presetName: preset }
    )

    if (result.success) {
      grantsCreated++
    } else {
      errors.push(`Failed to grant ${grantConfig.permission} for ${grantConfig.provider}: ${result.error}`)
    }
  }

  return {
    success: errors.length === 0,
    grantsCreated,
    errors,
  }
}

/**
 * Revoke a permission grant
 */
export async function revokePermission(grantId: string): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient()

  const { error } = await supabase
    .from('permissions_grants')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', grantId)

  if (error) {
    console.error('[PermissionEngine] Error revoking permission:', error)
    return { success: false, error: error.message }
  }

  return { success: true }
}

/**
 * Get all active permissions for an identity
 */
export async function getIdentityPermissions(identityId: string): Promise<PermissionGrant[]> {
  const supabase = await createClient()

  const { data: grants, error } = await supabase
    .from('permissions_grants')
    .select('*')
    .eq('identity_id', identityId)
    .is('revoked_at', null)
    .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('[PermissionEngine] Error fetching permissions:', error)
    return []
  }

  return (grants || []).map((grant) => ({
    id: grant.id,
    identityId: grant.identity_id,
    provider: grant.provider,
    permission: grant.permission as PermissionPrimitive,
    scope: grant.scope_json as PermissionScope,
    expiresAt: grant.expires_at,
    rateLimit: grant.rate_limit_json as any,
    grantedBy: grant.granted_by as any,
    presetName: grant.preset_name as PermissionPreset | undefined,
    isTemporary: grant.is_temporary,
    createdAt: grant.created_at,
    revokedAt: grant.revoked_at,
  }))
}
