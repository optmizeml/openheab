/**
 * ATTESTATION & ENFORCEMENT LAYER - Webhook Delivery
 * 
 * PHASE 3: Live status webhooks for counterparties
 */

import { createClient } from '@/lib/supabase/server'
import crypto from 'crypto'

export type WebhookEventType = 
  | 'attestation.issued'
  | 'attestation.revoked'
  | 'commitment.violated'
  | 'guarantee.degraded'
  | 'guarantee.restored'

export interface WebhookSubscription {
  id: string
  organizationId: string
  subscriberOrganizationId?: string
  webhookUrl: string
  eventTypes: WebhookEventType[]
  secret: string
  isActive: boolean
  lastDeliveryAt?: Date
  lastDeliveryStatus?: string
  failureCount: number
}

/**
 * Deliver webhook event
 */
export async function deliverWebhookEvent(
  subscriptionId: string,
  eventType: WebhookEventType,
  payload: Record<string, any>
): Promise<void> {
  const supabase = await createClient()

  // Get subscription
  const { data: subscription } = await supabase
    .from('webhook_subscriptions')
    .select('*')
    .eq('id', subscriptionId)
    .single()

  if (!subscription || !subscription.is_active) {
    return
  }

  // Check if subscription is for this event type
  const eventTypes = subscription.event_types as string[]
  if (!eventTypes.includes(eventType)) {
    return
  }

  // Create signature
  const timestamp = Date.now()
  const body = JSON.stringify(payload)
  const signature = createWebhookSignature(subscription.secret, timestamp, body)

  // Create delivery record
  const { data: delivery } = await supabase
    .from('webhook_deliveries')
    .insert({
      subscription_id: subscriptionId,
      event_type: eventType,
      payload: payload,
      signature,
      status: 'pending',
    })
    .select()
    .single()

  if (!delivery) {
    return
  }

  try {
    // PDL: Add reference headers if execution_event_id available
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-ExecutionOS-Signature': signature,
      'X-ExecutionOS-Timestamp': timestamp.toString(),
      'X-ExecutionOS-Event': eventType,
    }

    // Extract execution_event_id from payload if available
    let executionEventId: string | undefined
    try {
      const payloadData = JSON.parse(body)
      executionEventId = payloadData.execution_event_id || payloadData.event?.execution_event_id
    } catch {
      // Ignore parse errors
    }

    if (executionEventId) {
      // Get compatibility contract for headers
      try {
        const { computeCounterpartyCompatibility } = await import('@/lib/compatibility/compute')
        const { isSharedReferenceState } = await import('@/lib/gravity/coordination')
        const { computeOperationalReputation, deriveOrgFingerprint } = await import('@/lib/reputation/compute')
        const supabase = await createClient()
        
        // Get org_id from execution_event
        const { data: event } = await supabase
          .from('execution_events')
          .select('organization_id')
          .eq('execution_event_id', executionEventId)
          .maybeSingle()

        if (event?.organization_id) {
          // Derive counterparty from webhook URL domain
          const webhookDomain = new URL(subscription.webhook_url).hostname
          const { deriveCounterpartyFingerprint } = await import('@/lib/enrollment/encounter-tracking')
          const counterpartyFingerprint = deriveCounterpartyFingerprint({
            referrerDomain: webhookDomain,
          })

          if (counterpartyFingerprint) {
            const behaviorMode = await computeCounterpartyCompatibility(
              supabase,
              event.organization_id,
              counterpartyFingerprint
            )
            headers['X-ExecutionOS-Behavior'] = behaviorMode
            headers['X-ExecutionOS-Authority'] =
              behaviorMode === 'delegate' || behaviorMode === 'rely' ? 'authoritative' : 'advisory'

            const shared = await isSharedReferenceState(supabase, event.organization_id, counterpartyFingerprint)
            headers['X-ExecutionOS-Reference-State'] = shared ? 'shared' : 'unilateral'

            // Add reference header
            headers['X-ExecutionOS-Ref'] = `executionos://ref/${executionEventId}`
          }

          // Add reputation reference
          const orgFingerprint = deriveOrgFingerprint(event.organization_id)
          const { data: cached } = await supabase
            .from('org_reputation_cache')
            .select('payload_json')
            .eq('org_fingerprint', orgFingerprint)
            .maybeSingle()

          if (cached?.payload_json) {
            const rep = cached.payload_json as { derived_status?: string }
            if (rep.derived_status === 'operational_backbone') {
              headers['X-ExecutionOS-Reference'] = 'backbone'
            } else if (rep.derived_status === 'highly_stable') {
              headers['X-ExecutionOS-Reference'] = 'stable'
            }
          }
        }
      } catch {
        // Best-effort; don't fail webhook delivery
      }
    }

    // Deliver webhook
    const response = await fetch(subscription.webhook_url, {
      method: 'POST',
      headers,
      body,
      signal: AbortSignal.timeout(10000), // 10 second timeout
    })

    // Update delivery status
    await supabase
      .from('webhook_deliveries')
      .update({
        status: response.ok ? 'delivered' : 'failed',
        delivered_at: new Date().toISOString(),
        response_status: response.status,
        response_body: await response.text().catch(() => null),
      })
      .eq('id', delivery.id)

    // Update subscription
    await supabase
      .from('webhook_subscriptions')
      .update({
        last_delivery_at: new Date().toISOString(),
        last_delivery_status: response.ok ? 'delivered' : 'failed',
        failure_count: response.ok ? 0 : (subscription.failure_count || 0) + 1,
      })
      .eq('id', subscriptionId)

    // Schedule retry if failed
    if (!response.ok && (subscription.failure_count || 0) < 5) {
      await scheduleWebhookRetry(delivery.id)
    }
  } catch (error) {
    // Mark as failed
    await supabase
      .from('webhook_deliveries')
      .update({
        status: 'failed',
        response_status: 0,
      })
      .eq('id', delivery.id)

    await supabase
      .from('webhook_subscriptions')
      .update({
        failure_count: (subscription.failure_count || 0) + 1,
      })
      .eq('id', subscriptionId)

    // Schedule retry
    if ((subscription.failure_count || 0) < 5) {
      await scheduleWebhookRetry(delivery.id)
    }
  }
}

/**
 * Create webhook signature
 */
function createWebhookSignature(secret: string, timestamp: number, body: string): string {
  const payload = `${timestamp}.${body}`
  return crypto.createHmac('sha256', secret).update(payload).digest('hex')
}

/**
 * Schedule webhook retry
 */
async function scheduleWebhookRetry(deliveryId: string): Promise<void> {
  const supabase = await createClient()

  // Get delivery
  const { data: delivery } = await supabase
    .from('webhook_deliveries')
    .select('retry_count')
    .eq('id', deliveryId)
    .single()

  if (!delivery) {
    return
  }

  const retryCount = (delivery.retry_count || 0) + 1
  const delayMs = Math.min(1000 * Math.pow(2, retryCount), 3600000) // Exponential backoff, max 1 hour
  const nextRetryAt = new Date(Date.now() + delayMs)

  await supabase
    .from('webhook_deliveries')
    .update({
      status: 'retrying',
      retry_count: retryCount,
      next_retry_at: nextRetryAt.toISOString(),
    })
    .eq('id', deliveryId)
}

/**
 * Notify subscribers of attestation event
 */
export async function notifyAttestationEvent(
  organizationId: string,
  eventType: WebhookEventType,
  payload: Record<string, any>
): Promise<void> {
  const supabase = await createClient()

  // Get active subscriptions for this organization
  const { data: subscriptions } = await supabase
    .from('webhook_subscriptions')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('is_active', true)

  for (const subscription of subscriptions || []) {
    await deliverWebhookEvent(subscription.id, eventType, payload)
  }
}

/**
 * Create webhook subscription
 */
export async function createWebhookSubscription(
  organizationId: string,
  subscription: {
    webhookUrl: string
    eventTypes: WebhookEventType[]
    subscriberOrganizationId?: string
  }
): Promise<WebhookSubscription> {
  const supabase = await createClient()

  // Generate secret
  const secret = crypto.randomBytes(32).toString('hex')

  const { data, error } = await supabase
    .from('webhook_subscriptions')
    .insert({
      organization_id: organizationId,
      subscriber_organization_id: subscription.subscriberOrganizationId,
      webhook_url: subscription.webhookUrl,
      event_types: subscription.eventTypes,
      secret,
      is_active: true,
    })
    .select()
    .single()

  if (error) {
    throw new Error(`Failed to create webhook subscription: ${error.message}`)
  }

  return mapToWebhookSubscription(data)
}

// Helper functions

function mapToWebhookSubscription(row: any): WebhookSubscription {
  return {
    id: row.id,
    organizationId: row.organization_id,
    subscriberOrganizationId: row.subscriber_organization_id,
    webhookUrl: row.webhook_url,
    eventTypes: row.event_types || [],
    secret: row.secret,
    isActive: row.is_active,
    lastDeliveryAt: row.last_delivery_at ? new Date(row.last_delivery_at) : undefined,
    lastDeliveryStatus: row.last_delivery_status,
    failureCount: row.failure_count || 0,
  }
}
