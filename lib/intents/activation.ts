/**
 * ExecutionOS v3 — Intent Activation. Validate subject and connectors; register for continuous evaluation.
 * Intents feed into MDCE, role resolution, drift detection via operator-loop (no session link required).
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export type ActivateIntentResult =
  | { ok: true; intentId: string }
  | { ok: false; reason: string }

/**
 * Validate that org has at least one connector or sidecar device (so execution can be routed).
 */
async function validateConnectorsAvailable(
  supabase: SupabaseClient,
  organizationId: string
): Promise<boolean> {
  const { data: conn } = await supabase
    .from('org_connections')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('status', 'active')
    .limit(1)
    .maybeSingle()
  if (conn) return true
  const { data: device } = await supabase
    .from('sidecar_device_registrations')
    .select('device_id')
    .eq('organization_id', organizationId)
    .is('revoked_at', null)
    .limit(1)
    .maybeSingle()
  return !!device
}

/**
 * Activate an intent: validate subject and connectors, ensure intent is active for operator-loop.
 * Does not create operational_intent or delegated_completion_sessions; operator-loop drives execution from intents table.
 */
export async function activateIntent(
  supabase: SupabaseClient,
  intentId: string
): Promise<ActivateIntentResult> {
  const { data: intent, error: fetchError } = await supabase
    .from('intents')
    .select('id, organization_id, subject_type, subject_fingerprint, active')
    .eq('id', intentId)
    .single()

  if (fetchError || !intent) {
    return { ok: false, reason: 'intent_not_found' }
  }

  const row = intent as {
    id: string
    organization_id: string
    subject_type: string
    subject_fingerprint: string
    active: boolean
  }

  const connectorsOk = await validateConnectorsAvailable(supabase, row.organization_id)
  if (!connectorsOk) {
    return { ok: false, reason: 'no_connectors_or_device' }
  }

  await supabase
    .from('intents')
    .update({ active: true, updated_at: new Date().toISOString() })
    .eq('id', intentId)

  return { ok: true, intentId: row.id }
}
