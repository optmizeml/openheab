/**
 * ExecutionOS v2.3 — Ingest mapped event from connector adapter. Append-only.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { MappedEvent } from './connector-registry'
import { recordCausalEvent } from '@/lib/causality/engine'

export async function ingestMappedEvent(
  supabase: SupabaseClient,
  mapped: MappedEvent,
  profileType: string,
  options?: { organizationId?: string; recordStripeWebhook?: boolean; recordProvisioningAdapter?: boolean }
): Promise<void> {
  try {
    await supabase
      .from('subject_profiles')
      .upsert(
        {
          subject_hash: mapped.subjectHash,
          profile_type: profileType,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'subject_hash' }
      )
  } catch {}

  if (options?.organizationId) {
    if (options.recordStripeWebhook) {
      const { recordStripeWebhookConnected } = await import('@/lib/monetization/activation-metrics')
      await recordStripeWebhookConnected(supabase, options.organizationId)
    }
    if (options.recordProvisioningAdapter) {
      const { recordProvisioningAdapterConnected } = await import('@/lib/monetization/activation-metrics')
      await recordProvisioningAdapterConnected(supabase, options.organizationId)
    }
    try {
      await supabase
        .from('execution_events')
        .upsert(
          {
            execution_event_id: mapped.executionEventId,
            organization_id: options.organizationId,
            subject_type: mapped.subjectType,
            subject_fingerprint: mapped.subjectFingerprint,
            event_type: mapped.eventType,
            finality_level: 'firm',
            confidence: 1,
            event_timestamp: mapped.finalizedAt.toISOString(),
            evidence_classification: 'financial',
            canonical: true,
          },
          { onConflict: 'execution_event_id', ignoreDuplicates: false }
        )
    } catch {}
  }

  await recordCausalEvent(supabase, {
    execution_event_id: mapped.executionEventId,
    subject_type: mapped.subjectType,
    subject_fingerprint: mapped.subjectFingerprint,
    event_type: mapped.eventType,
    finalized_at: mapped.finalizedAt.toISOString(),
    canonical: mapped.canonical,
  }).catch(() => {})
}
