/**
 * ENROLLMENT PACK DELIVERY
 * 
 * Delivers enrollment packs through appropriate channels.
 * Only when conditions are met.
 */

import { createClient } from '@/lib/supabase/server'
import { enqueueDelivery } from '@/lib/deliveries/queue'

export type DeliveryChannel = 'adapter' | 'verification_banner' | 'compact_footer'

/**
 * Check if pack should be delivered.
 */
export async function shouldDeliverPack(params: {
  organizationId: string
  counterpartyFingerprint: string
  executionEventId: string
}): Promise<boolean> {
  const supabase = await createClient()

  // Check if pack exists
  const { data: pack } = await supabase
    .from('enrollment_packs')
    .select('delivered_at, delivery_status')
    .eq('organization_id', params.organizationId)
    .eq('counterparty_fingerprint', params.counterpartyFingerprint)
    .order('generated_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!pack) {
    return false // No pack to deliver
  }

  // Check if already delivered in last 14 days
  if (pack.delivered_at) {
    const deliveredAt = new Date(pack.delivered_at)
    const daysSinceDelivery = (Date.now() - deliveredAt.getTime()) / (1000 * 60 * 60 * 24)
    if (daysSinceDelivery < 14) {
      return false // Too soon
    }
  }

  // Check if pack is pending (not already delivered)
  if (pack.delivery_status !== 'pending') {
    return false // Already delivered or failed
  }

  // Check if event is irreversible
  const { data: event } = await supabase
    .from('execution_events')
    .select('finality_level, canonical')
    .eq('execution_event_id', params.executionEventId)
    .single()

  if (!event || event.finality_level !== 'irreversible' || !event.canonical) {
    return false // Only deliver on irreversible, canonical encounters
  }

  // Safety: Do NOT deliver if guardian is degraded
  try {
    const { data: guardianState } = await supabase
      .from('system_protocol_state')
      .select('mode')
      .limit(1)
      .maybeSingle()

    const guardianMode = (guardianState?.mode as string) || 'normal'
    if (guardianMode === 'degraded' || guardianMode === 'unsafe' || guardianMode === 'halted') {
      return false // Guardian degraded, do not deliver
    }
  } catch {
    // Guardian state table might not exist, continue
  }

  return true
}

/**
 * Deliver enrollment pack.
 */
export async function deliverEnrollmentPack(params: {
  organizationId: string
  counterpartyFingerprint: string
  executionEventId: string
  channel: DeliveryChannel
  adapterSystemName?: string
  adapterTargetFingerprint?: string
}): Promise<void> {
  const supabase = await createClient()

  // Get pack
  const { data: pack } = await supabase
    .from('enrollment_packs')
    .select('id, pack_content')
    .eq('organization_id', params.organizationId)
    .eq('counterparty_fingerprint', params.counterpartyFingerprint)
    .eq('delivery_status', 'pending')
    .order('generated_at', { ascending: false })
    .limit(1)
    .single()

  if (!pack) {
    throw new Error('No pack found to deliver')
  }

  // Build delivery message
  const message = buildDeliveryMessage(pack.pack_content as any)

  // Deliver via appropriate channel
  if (params.channel === 'adapter' && params.adapterSystemName && params.adapterTargetFingerprint) {
    // Deliver via proof propagation adapter
    await deliverViaAdapter({
      organizationId: params.organizationId,
      systemName: params.adapterSystemName,
      targetFingerprint: params.adapterTargetFingerprint,
      message,
      executionEventId: params.executionEventId,
    })
  } else {
    // Mark for delivery via verification page
    await supabase
      .from('enrollment_packs')
      .update({
        delivery_channel: params.channel,
        delivery_status: 'pending', // Will be marked delivered when shown
        last_delivery_attempt_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', pack.id)
  }

  // Mark as delivered
  await supabase
    .from('enrollment_packs')
    .update({
      delivered_at: new Date().toISOString(),
      delivery_status: 'delivered',
      delivery_channel: params.channel,
      updated_at: new Date().toISOString(),
    })
    .eq('id', pack.id)
}

/**
 * Build delivery message (neutral, factual).
 */
function buildDeliveryMessage(packContent: any): string {
  const eventList = packContent.section1?.events
    ?.slice(0, 3)
    .map((e: any) => `- ${e.subject_type} ${e.event_type} (${e.finality_level})`)
    .join('\n') || 'Multiple finalized outcomes'

  return `Your system has processed multiple finalized outcomes from the same source.
You can automate this interaction.

${packContent.section1?.title || 'What you already rely on'}:
${eventList}

This document explains how to remove the remaining manual checks.`
}

/**
 * Deliver via adapter (Jira/Zendesk/Slack).
 */
async function deliverViaAdapter(params: {
  organizationId: string
  systemName: string
  targetFingerprint: string
  message: string
  executionEventId: string
}): Promise<void> {
  const deliverySecret =
    process.env.EXECUTIONOS_DELIVERY_SECRET || process.env.EXECUTIONOS_LEDGER_SIGNING_SECRET

  await enqueueDelivery({
    organizationId: params.organizationId,
    destinationType: 'webhook',
    destinationUrl: `enrollment://${params.systemName}/${params.targetFingerprint}`,
    payload: {
      type: 'executionos.enrollment.pack',
      message: params.message,
      execution_event_id: params.executionEventId,
      occurredAt: new Date().toISOString(),
    },
    idempotencyKey: `enrollment-${params.organizationId}-${params.systemName}-${params.targetFingerprint}`,
    secret: deliverySecret || undefined,
  })
}
