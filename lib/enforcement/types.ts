/**
 * EEL — Canonical adapter action keys (system.action)
 * Mapping support only; adapters may be implemented per system.
 */
export type CanonicalAdapterAction =
  | 'jira.close_ticket_confirmed'
  | 'xero.request_refund'
  | 'okta.revoke_access'
  | 'vendor.cancel_subscription'
  | 'payments.reverse_payment'

export function parseAdapterAction(key: string): { system: string; action: string } | null {
  const i = key.indexOf('.')
  if (i <= 0) return null
  return { system: key.slice(0, i), action: key.slice(i + 1) }
}
