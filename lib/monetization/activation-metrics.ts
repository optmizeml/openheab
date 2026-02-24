/**
 * ExecutionOS v2.2 — Activation funnel instrumentation. No PII.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

const now = () => new Date().toISOString()

export async function recordStripeWebhookConnected(
  supabase: SupabaseClient,
  organizationId: string
): Promise<void> {
  try {
    await supabase
      .from('activation_metrics')
      .upsert(
        {
          organization_id: organizationId,
          stripe_webhook_connected: true,
          last_active_at: now(),
          updated_at: now(),
        },
        { onConflict: 'organization_id' }
      )
  } catch {}
}

export async function recordProvisioningAdapterConnected(
  supabase: SupabaseClient,
  organizationId: string
): Promise<void> {
  try {
    await supabase
      .from('activation_metrics')
      .upsert(
        {
          organization_id: organizationId,
          provisioning_adapter_connected: true,
          last_active_at: now(),
          updated_at: now(),
        },
        { onConflict: 'organization_id' }
      )
  } catch {}
}

export async function recordCanonicalEvent(
  supabase: SupabaseClient,
  organizationId: string
): Promise<void> {
  const { data: row } = await supabase
    .from('activation_metrics')
    .select('first_canonical_event_at')
    .eq('organization_id', organizationId)
    .maybeSingle()

  try {
    await supabase
      .from('activation_metrics')
      .upsert(
        {
          organization_id: organizationId,
          first_canonical_event_at: row?.first_canonical_event_at ?? now(),
          last_active_at: now(),
          updated_at: now(),
        },
        { onConflict: 'organization_id' }
      )
  } catch {}
}

export async function recordFirstDriftDetected(
  supabase: SupabaseClient,
  organizationId: string
): Promise<void> {
  const { data: row } = await supabase
    .from('activation_metrics')
    .select('first_drift_detected_at')
    .eq('organization_id', organizationId)
    .maybeSingle()

  if (row?.first_drift_detected_at) return

  try {
    await supabase
      .from('activation_metrics')
      .upsert(
        {
          organization_id: organizationId,
          first_drift_detected_at: now(),
          last_active_at: now(),
          updated_at: now(),
        },
        { onConflict: 'organization_id' }
      )
  } catch {}
}

export async function recordFirstPolicyProceed(
  supabase: SupabaseClient,
  organizationId: string
): Promise<void> {
  const { data: row } = await supabase
    .from('activation_metrics')
    .select('first_policy_proceed_at')
    .eq('organization_id', organizationId)
    .maybeSingle()

  if (row?.first_policy_proceed_at) return

  try {
    await supabase
      .from('activation_metrics')
      .upsert(
        {
          organization_id: organizationId,
          first_policy_proceed_at: now(),
          last_active_at: now(),
          updated_at: now(),
        },
        { onConflict: 'organization_id' }
      )
  } catch {}
}

export async function incrementSubjectsCleared(
  supabase: SupabaseClient,
  organizationId: string
): Promise<void> {
  const { data: row } = await supabase
    .from('activation_metrics')
    .select('subjects_cleared_count')
    .eq('organization_id', organizationId)
    .maybeSingle()

  const count = (row?.subjects_cleared_count ?? 0) + 1

  try {
    await supabase
      .from('activation_metrics')
      .upsert(
        {
          organization_id: organizationId,
          subjects_cleared_count: count,
          last_active_at: now(),
          updated_at: now(),
        },
        { onConflict: 'organization_id' }
      )
  } catch {}
}

export async function recordDeletedReconciliationJobs(
  supabase: SupabaseClient,
  organizationId: string,
  deleted: boolean
): Promise<void> {
  try {
    await supabase
      .from('activation_metrics')
      .upsert(
        {
          organization_id: organizationId,
          organization_deleted_reconciliation_jobs: deleted,
          updated_at: now(),
        },
        { onConflict: 'organization_id' }
      )
  } catch {}
}
