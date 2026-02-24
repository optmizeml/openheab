/**
 * ExecutionOS v2.1 — Stripe event type mapping to canonical event_type.
 * No business logic; only deterministic mapping.
 */

export function mapStripeEventType(stripeEventType: string): string | null {
  const mapping: Record<string, string> = {
    'invoice.paid': 'invoice_paid',
    'invoice.payment_failed': 'invoice_failed',
    'customer.subscription.created': 'subscription_created',
    'customer.subscription.deleted': 'subscription_canceled',
    'charge.succeeded': 'payment_captured',
  }
  return mapping[stripeEventType] ?? null
}
