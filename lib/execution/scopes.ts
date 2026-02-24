/**
 * Phase 42 — Execution scopes. No connector/sidecar/runtime execution unless enabled scope binding exists.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export type ExecutionPlane = 'connectors' | 'sidecar' | 'runtime_node'

export interface ScopeBinding {
  scopeId: string
  enabled: boolean
  allowedPlanes: string[]
  allowedActionKeys: string[]
}

/**
 * Get enabled scope bindings for a connection (connectors plane).
 * Reads from execution_scopes_connections first (persistence), then falls back to bindings.
 */
export async function getScopesForConnection(
  supabase: SupabaseClient,
  connectionId: string
): Promise<ScopeBinding[]> {
  const { data: persisted } = await supabase
    .from('execution_scopes_connections')
    .select('scopes_json')
    .eq('connection_id', connectionId)
    .maybeSingle()
  if (persisted?.scopes_json) {
    const json = persisted.scopes_json as { allowed_action_keys?: string[]; allowed_planes?: string[] }
    if (json.allowed_action_keys || json.allowed_planes) {
      return [
        {
          scopeId: 'persisted',
          enabled: true,
          allowedPlanes: json.allowed_planes ?? ['connectors'],
          allowedActionKeys: json.allowed_action_keys ?? [],
        },
      ]
    }
  }

  const { data: bindings } = await supabase
    .from('connection_scope_bindings')
    .select('scope_id, enabled')
    .eq('connection_id', connectionId)
    .eq('enabled', true)
  if (!bindings?.length) return []
  const scopeIds = (bindings as { scope_id: string }[]).map((b) => b.scope_id)
  const { data: scopes } = await supabase
    .from('execution_scopes')
    .select('id, allowed_planes, allowed_action_keys')
    .in('id', scopeIds)
  const scopeMap = new Map(
    (scopes ?? []).map((s: any) => [s.id, { allowedPlanes: s.allowed_planes ?? [], allowedActionKeys: s.allowed_action_keys ?? [] }])
  )
  return (bindings as { scope_id: string; enabled: boolean }[])
    .filter((b) => scopeMap.has(b.scope_id))
    .map((b) => ({
      scopeId: b.scope_id,
      enabled: b.enabled,
      allowedPlanes: scopeMap.get(b.scope_id)!.allowedPlanes,
      allowedActionKeys: scopeMap.get(b.scope_id)!.allowedActionKeys,
    }))
}

/**
 * Get enabled scope bindings for a device (sidecar or runtime).
 * Reads from execution_scopes_devices first (persistence), then falls back to bindings.
 */
export async function getScopesForDevice(
  supabase: SupabaseClient,
  organizationId: string,
  deviceId: string,
  isRuntime: boolean = false
): Promise<ScopeBinding[]> {
  const { data: persisted } = await supabase
    .from('execution_scopes_devices')
    .select('scopes_json')
    .eq('organization_id', organizationId)
    .eq('device_id', deviceId)
    .maybeSingle()
  if (persisted?.scopes_json) {
    const json = persisted.scopes_json as { allowed_action_keys?: string[]; allowed_planes?: string[] }
    if (json.allowed_action_keys || json.allowed_planes) {
      return [
        {
          scopeId: 'persisted',
          enabled: true,
          allowedPlanes: json.allowed_planes ?? (isRuntime ? ['runtime_node'] : ['sidecar']),
          allowedActionKeys: json.allowed_action_keys ?? [],
        },
      ]
    }
  }

  const { data: bindings } = await supabase
    .from('device_scope_bindings')
    .select('scope_id, enabled')
    .eq('organization_id', organizationId)
    .eq('device_id', deviceId)
    .eq('enabled', true)
    .eq('is_runtime', isRuntime)
  if (!bindings?.length) return []
  const scopeIds = (bindings as { scope_id: string }[]).map((b) => b.scope_id)
  const { data: scopes } = await supabase
    .from('execution_scopes')
    .select('id, allowed_planes, allowed_action_keys')
    .in('id', scopeIds)
  const scopeMap = new Map(
    (scopes ?? []).map((s: any) => [s.id, { allowedPlanes: s.allowed_planes ?? [], allowedActionKeys: s.allowed_action_keys ?? [] }])
  )
  return (bindings as { scope_id: string; enabled: boolean }[])
    .filter((b) => scopeMap.has(b.scope_id))
    .map((b) => ({
      scopeId: b.scope_id,
      enabled: b.enabled,
      allowedPlanes: scopeMap.get(b.scope_id)!.allowedPlanes,
      allowedActionKeys: scopeMap.get(b.scope_id)!.allowedActionKeys,
    }))
}

/**
 * Check if (plane, actionKey) is allowed by bindings. Empty bindings => not allowed.
 */
export function isActionAllowedByScopes(
  plane: ExecutionPlane,
  actionKey: string,
  bindings: ScopeBinding[]
): boolean {
  if (!bindings.length) return false
  const allowed = bindings.some((b) => {
    if (!b.enabled) return false
    const planesOk = b.allowedPlanes.length === 0 || b.allowedPlanes.includes(plane)
    const actionsOk = b.allowedActionKeys.length === 0 || b.allowedActionKeys.includes(actionKey)
    return planesOk && actionsOk
  })
  return allowed
}

/**
 * Check if any enabled binding allows this plane (for plan-engine: plane selection).
 */
export function isPlaneAllowedByScopes(plane: ExecutionPlane, bindings: ScopeBinding[]): boolean {
  if (!bindings.length) return false
  return bindings.some((b) => b.enabled && (b.allowedPlanes.length === 0 || b.allowedPlanes.includes(plane)))
}

/**
 * Get all allowed action keys from scope bindings (for proposal validation).
 */
export function getAllowedActionKeys(bindings: ScopeBinding[]): Set<string> {
  const allowed = new Set<string>()
  for (const binding of bindings) {
    if (!binding.enabled) continue
    for (const actionKey of binding.allowedActionKeys) {
      allowed.add(actionKey)
    }
    // Empty allowedActionKeys means all actions allowed for this binding
    if (binding.allowedActionKeys.length === 0) {
      // Return special marker - caller should treat as "all allowed" for this plane
      // For now, we'll include common safe actions
      allowed.add('comment')
      allowed.add('note')
      allowed.add('message')
      allowed.add('attach_reference')
      allowed.add('repair_drift')
    }
  }
  return allowed
}
