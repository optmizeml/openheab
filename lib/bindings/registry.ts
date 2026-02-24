/**
 * Default Network Effect Layer — Subject binding registry.
 * Tracks where subjects are bound (device/connection) for autopilot routing.
 * No PII, fingerprint-only.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export type ProviderHint =
  | 'slack'
  | 'jira'
  | 'zendesk'
  | 'salesforce'
  | 'okta'
  | 'google'
  | 'stripe'
  | 'microsoft'
  | 'web'

export interface SubjectBinding {
  id: string
  organizationId: string
  deviceId: string | null
  connectionId: string | null
  subjectType: string
  subjectFingerprint: string
  providerHint: ProviderHint | null
  tabContextHash: string | null
  createdAt: string
}

/**
 * Create a subject binding.
 */
export async function createSubjectBinding(
  supabase: SupabaseClient,
  params: {
    organizationId: string
    deviceId?: string | null
    connectionId?: string | null
    subjectType: string
    subjectFingerprint: string
    providerHint?: ProviderHint | null
    tabContextHash?: string | null
  }
): Promise<string> {
  const { data, error } = await supabase
    .from('subject_bindings')
    .insert({
      organization_id: params.organizationId,
      device_id: params.deviceId ?? null,
      connection_id: params.connectionId ?? null,
      subject_type: params.subjectType,
      subject_fingerprint: params.subjectFingerprint,
      provider_hint: params.providerHint ?? null,
      tab_context_hash: params.tabContextHash ?? null,
    })
    .select('id')
    .single()

  if (error) throw error
  return (data as { id: string }).id
}

/**
 * Get bindings for a subject.
 */
export async function getSubjectBindings(
  supabase: SupabaseClient,
  organizationId: string,
  subjectType: string,
  subjectFingerprint: string
): Promise<SubjectBinding[]> {
  const { data, error } = await supabase
    .from('subject_bindings')
    .select('id, organization_id, device_id, connection_id, subject_type, subject_fingerprint, provider_hint, tab_context_hash, created_at')
    .eq('organization_id', organizationId)
    .eq('subject_type', subjectType)
    .eq('subject_fingerprint', subjectFingerprint)
    .order('created_at', { ascending: false })

  if (error) return []
  return (data ?? []).map((r: any) => ({
    id: r.id,
    organizationId: r.organization_id,
    deviceId: r.device_id,
    connectionId: r.connection_id,
    subjectType: r.subject_type,
    subjectFingerprint: r.subject_fingerprint,
    providerHint: r.provider_hint,
    tabContextHash: r.tab_context_hash,
    createdAt: r.created_at,
  }))
}

/**
 * Get best binding for autopilot routing (prefers connector > sidecar > runtime).
 */
export async function getBestBindingForRouting(
  supabase: SupabaseClient,
  organizationId: string,
  subjectType: string,
  subjectFingerprint: string,
  providerHint?: ProviderHint | null
): Promise<SubjectBinding | null> {
  const bindings = await getSubjectBindings(supabase, organizationId, subjectType, subjectFingerprint)
  if (bindings.length === 0) return null

  // Prefer connector if provider_hint matches
  if (providerHint) {
    const connectorBinding = bindings.find((b) => b.connectionId && b.providerHint === providerHint)
    if (connectorBinding) return connectorBinding
  }

  // Prefer connector > sidecar > runtime
  const connectorBinding = bindings.find((b) => b.connectionId)
  if (connectorBinding) return connectorBinding

  const deviceBinding = bindings.find((b) => b.deviceId)
  if (deviceBinding) return deviceBinding

  return bindings[0]
}
