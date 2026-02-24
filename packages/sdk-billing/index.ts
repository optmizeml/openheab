/**
 * ExecutionOS v2.1/v2.2 — Minimal billing SDK. Simple fetch wrapper. < 200 lines.
 */

export interface ClearingResponse {
  canonical: boolean
  causal_chain: {
    upstream: Array<{ event_id: string; relation: string; caused_by: string }>
    downstream: Array<{ event_id: string; relation: string; caused_by: string }>
  }
  reliance_level: string
  policy: 'proceed' | 'wait' | 'record_only' | 'reconcile' | 'ignore'
  drift_status: 'aligned' | 'lagging' | 'diverged'
  policy_hash: string
  causal_hash: string
  clearing_reference_url?: string
  billing_status?: 'paid_and_provisioned' | 'paid_pending_provision' | 'failed_access_active' | 'canceled_access_revoked' | 'inconsistent'
}

export interface UsageResponse {
  subjects_cleared: number
  weighted_volume: number
  drift_events: number
}

const DEFAULT_BASE_URL = 'https://api.executionos.com'

export async function verifyClearing(
  executionEventId: string,
  baseUrl: string = DEFAULT_BASE_URL
): Promise<ClearingResponse> {
  const response = await fetch(`${baseUrl}/api/public/clearing/${executionEventId}`)
  if (!response.ok) throw new Error(`Clearing verification failed: ${response.statusText}`)
  return response.json()
}

export async function getPolicy(
  executionEventId: string,
  baseUrl: string = DEFAULT_BASE_URL
): Promise<ClearingResponse['policy']> {
  const clearing = await verifyClearing(executionEventId, baseUrl)
  return clearing.policy
}

export async function getBillingStatus(
  executionEventId: string,
  baseUrl: string = DEFAULT_BASE_URL
): Promise<ClearingResponse['billing_status'] | null> {
  const clearing = await verifyClearing(executionEventId, baseUrl)
  return clearing.billing_status ?? null
}

/** v2.2: Trigger activation metrics by calling clearing (server records canonical/drift/proceed). */
export async function trackActivation(
  executionEventId: string,
  baseUrl: string = DEFAULT_BASE_URL
): Promise<ClearingResponse> {
  return verifyClearing(executionEventId, baseUrl)
}

/** v2.2: Current month usage (requires auth). */
export async function getUsage(
  baseUrl: string = DEFAULT_BASE_URL,
  accessToken?: string
): Promise<UsageResponse> {
  const headers: Record<string, string> = {}
  if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`
  const response = await fetch(`${baseUrl}/api/developer/usage`, { headers })
  if (!response.ok) throw new Error(`Usage fetch failed: ${response.statusText}`)
  return response.json()
}

/** v2.2: Clearing reference URL for counterparty exposure. */
export function getClearingReference(
  executionEventId: string,
  baseUrl: string = DEFAULT_BASE_URL
): string {
  return `${baseUrl.replace(/\/$/, '')}/api/public/clearing/${executionEventId}`
}
