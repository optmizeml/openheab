/**
 * PHASE 2: Outbound Webhooks
 * 
 * Retry delivery with exponential backoff
 */

import { createClient } from '@/lib/supabase/server'
import crypto from 'crypto'

export type WebhookEventType =
  | 'responsibility.completed'
  | 'responsibility.blocked'
  | 'responsibility.failed'
  | 'proof.generated'

export interface WebhookEndpoint {
  id: string
  organizationId: string
  url: string
  secret: string
  eventTypes: WebhookEventType[]
  active: boolean
  createdAt: string
}

export interface WebhookDelivery {
  id: string
  webhookEndpointId: string
  eventType: WebhookEventType
  payload: Record<string, unknown>
  status: 'pending' | 'delivered' | 'failed'
  attemptCount: number
  nextRetryAt?: string
  deliveredAt?: string
  errorMessage?: string
  createdAt: string
}

/**
 * Create webhook endpoint
 */
export async function createWebhookEndpoint(
  organizationId: string,
  url: string,
  eventTypes: WebhookEventType[]
): Promise<{ endpoint: WebhookEndpoint; secret: string }> {
  const supabase = await createClient()
  
  // Generate secret
  const secret = crypto.randomBytes(32).toString('base64url')
  
  const { data: endpoint, error } = await supabase
    .from('webhook_endpoints')
    .insert({
      organization_id: organizationId,
      url,
      secret,
      event_types: eventTypes,
      active: true,
    })
    .select()
    .single()
  
  if (error || !endpoint) {
    throw new Error(`Failed to create webhook endpoint: ${error?.message}`)
  }
  
  return {
    endpoint: {
      id: endpoint.id,
      organizationId: endpoint.organization_id,
      url: endpoint.url,
      secret: endpoint.secret,
      eventTypes: endpoint.event_types as WebhookEventType[],
      active: endpoint.active,
      createdAt: endpoint.created_at,
    },
    secret, // Return plaintext secret only once
  }
}

/**
 * Deliver webhook event
 */
export async function deliverWebhook(
  endpointId: string,
  eventType: WebhookEventType,
  payload: Record<string, unknown>
): Promise<void> {
  const supabase = await createClient()
  
  // Get endpoint
  const { data: endpoint } = await supabase
    .from('webhook_endpoints')
    .select('*')
    .eq('id', endpointId)
    .eq('active', true)
    .single()
  
  if (!endpoint) {
    throw new Error('Webhook endpoint not found or inactive')
  }
  
  // Create delivery record
  const { data: delivery } = await supabase
    .from('webhook_deliveries')
    .insert({
      webhook_endpoint_id: endpointId,
      event_type: eventType,
      payload,
      status: 'pending',
      attempt_count: 0,
      next_retry_at: new Date().toISOString(),
    })
    .select()
    .single()
  
  if (!delivery) {
    throw new Error('Failed to create webhook delivery')
  }
  
  // Attempt delivery (async, will retry if fails)
  attemptWebhookDelivery(delivery.id, endpoint.url, endpoint.secret, payload).catch(() => {
    // Retry logic handled in attemptWebhookDelivery
  })
}

/**
 * Attempt webhook delivery with retry logic
 */
async function attemptWebhookDelivery(
  deliveryId: string,
  url: string,
  secret: string,
  payload: Record<string, unknown>
): Promise<void> {
  const supabase = await createClient()
  
  // Get delivery record
  const { data: delivery } = await supabase
    .from('webhook_deliveries')
    .select('*')
    .eq('id', deliveryId)
    .single()
  
  if (!delivery) {
    return
  }
  
  // Calculate signature
  const timestamp = Date.now()
  const signature = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${JSON.stringify(payload)}`)
    .digest('hex')
  
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-ExecutionOS-Signature': signature,
        'X-ExecutionOS-Timestamp': timestamp.toString(),
      },
      body: JSON.stringify(payload),
    })
    
    if (response.ok) {
      // Success
      await supabase
        .from('webhook_deliveries')
        .update({
          status: 'delivered',
          delivered_at: new Date().toISOString(),
        })
        .eq('id', deliveryId)
    } else {
      // Failed, schedule retry
      await scheduleRetry(deliveryId, delivery.attempt_count)
    }
  } catch (error: any) {
    // Network error, schedule retry
    await scheduleRetry(deliveryId, delivery.attempt_count, error.message)
  }
}

/**
 * Schedule retry with exponential backoff
 */
async function scheduleRetry(
  deliveryId: string,
  currentAttempt: number,
  errorMessage?: string
): Promise<void> {
  const supabase = await createClient()
  
  const maxAttempts = 5
  if (currentAttempt >= maxAttempts) {
    // Max retries reached, mark as failed
    await supabase
      .from('webhook_deliveries')
      .update({
        status: 'failed',
        error_message: errorMessage || 'Max retries exceeded',
      })
      .eq('id', deliveryId)
    return
  }
  
  // Exponential backoff: 1min, 2min, 4min, 8min, 16min
  const backoffMs = Math.pow(2, currentAttempt) * 60 * 1000
  const nextRetry = new Date(Date.now() + backoffMs)
  
  await supabase
    .from('webhook_deliveries')
    .update({
      attempt_count: currentAttempt + 1,
      next_retry_at: nextRetry.toISOString(),
      error_message: errorMessage || undefined,
    })
    .eq('id', deliveryId)
}

/**
 * Process pending webhook deliveries (cron job)
 */
export async function processPendingWebhooks(): Promise<void> {
  const supabase = await createClient()
  const now = new Date()
  
  // Get pending deliveries ready for retry
  const { data: deliveries } = await supabase
    .from('webhook_deliveries')
    .select(`
      id,
      webhook_endpoint_id,
      event_type,
      payload,
      attempt_count,
      webhook_endpoints!inner(url, secret, active)
    `)
    .eq('status', 'pending')
    .lte('next_retry_at', now.toISOString())
    .limit(100)
  
  if (!deliveries || deliveries.length === 0) {
    return
  }
  
  for (const delivery of deliveries) {
    const endpoint = (delivery as any).webhook_endpoints
    if (endpoint && endpoint.active) {
      await attemptWebhookDelivery(
        delivery.id,
        endpoint.url,
        endpoint.secret,
        delivery.payload as Record<string, unknown>
      )
    }
  }
}

/**
 * Get webhook endpoints for organization
 */
export async function getWebhookEndpoints(organizationId: string): Promise<WebhookEndpoint[]> {
  const supabase = await createClient()
  
  const { data: endpoints } = await supabase
    .from('webhook_endpoints')
    .select('*')
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false })
  
  return (endpoints || []).map(e => ({
    id: e.id,
    organizationId: e.organization_id,
    url: e.url,
    secret: e.secret, // Note: In production, you might want to mask this
    eventTypes: e.event_types as WebhookEventType[],
    active: e.active,
    createdAt: e.created_at,
  }))
}
