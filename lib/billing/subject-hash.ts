/**
 * ExecutionOS v2.1 — Billing subject hash derivation.
 * sha256("billing|" + subscription_id)
 */

import { createHash } from 'crypto'

export function deriveBillingSubjectHash(subscriptionId: string): string {
  return createHash('sha256').update(`billing|${subscriptionId}`).digest('hex')
}
