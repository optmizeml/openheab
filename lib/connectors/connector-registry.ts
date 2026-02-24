/**
 * ExecutionOS v2.3 — Connector abstraction. Vendor-neutral; add adapter = add connector.
 */

import type { SubjectProfileType } from '@/lib/clearing/subject-profiles'

export interface MappedEvent {
  subjectHash: string
  eventType: string
  canonical: boolean
  finalizedAt: Date
  executionEventId: string
  subjectType: string
  subjectFingerprint: string
}

export interface ConnectorAdapter {
  name: string
  profileType: SubjectProfileType
  mapEvent(rawPayload: unknown): MappedEvent | null
}

const adapters = new Map<string, ConnectorAdapter>()

async function stripeAdapter(): Promise<ConnectorAdapter> {
  const { mapStripeEventType } = await import('@/lib/billing/stripe-mapping')
  const { deriveBillingSubjectHash } = await import('@/lib/billing/subject-hash')
  return {
    name: 'stripe',
    profileType: 'billing_profile',
    mapEvent(raw: unknown): MappedEvent | null {
      const event = raw as { id?: string; type?: string; created?: number; data?: { object?: Record<string, unknown> } }
      if (!event?.type) return null
      const eventType = mapStripeEventType(event.type)
      if (!eventType) return null
      const obj = event.data?.object
      const subscriptionId = obj?.subscription ?? obj?.id ?? obj?.customer
      if (!subscriptionId) return null
      const subjectHash = deriveBillingSubjectHash(String(subscriptionId))
      const executionEventId = `stripe_${event.id}`
      return {
        subjectHash,
        eventType,
        canonical: true,
        finalizedAt: new Date((event.created ?? 0) * 1000),
        executionEventId,
        subjectType: 'billing',
        subjectFingerprint: String(subscriptionId),
      }
    },
  }
}

async function provisioningAdapter(): Promise<ConnectorAdapter> {
  const { deriveBillingSubjectHash } = await import('@/lib/billing/subject-hash')
  return {
    name: 'provisioning',
    profileType: 'billing_profile',
    mapEvent(raw: unknown): MappedEvent | null {
      const body = raw as { subscription_id?: string; action?: string }
      const subscription_id = body?.subscription_id
      const action = body?.action
      if (!subscription_id || (action !== 'grant' && action !== 'revoke')) return null
      const eventType = action === 'grant' ? 'access_granted' : 'access_revoked'
      const subjectHash = deriveBillingSubjectHash(subscription_id)
      const executionEventId = `provisioning_${subscription_id}_${action}_${Date.now()}`
      return {
        subjectHash,
        eventType,
        canonical: true,
        finalizedAt: new Date(),
        executionEventId,
        subjectType: 'billing',
        subjectFingerprint: subscription_id,
      }
    },
  }
}

export function registerConnector(adapter: ConnectorAdapter): void {
  adapters.set(adapter.name, adapter)
}

export function getConnector(name: string): ConnectorAdapter | undefined {
  return adapters.get(name)
}

export function getAllConnectors(): ConnectorAdapter[] {
  return Array.from(adapters.values())
}

let initialized = false
export async function ensureConnectorsRegistered(): Promise<void> {
  if (initialized) return
  registerConnector(await stripeAdapter())
  registerConnector(await provisioningAdapter())
  initialized = true
}
