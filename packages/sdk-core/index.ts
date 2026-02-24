/**
 * ExecutionOS v2.3/v2.4 — Ecosystem SDK core. Pure fetch wrappers. No auth embedded. < 300 lines.
 */

const DEFAULT_BASE = 'https://executionos.com'

export interface ClearingResponse {
  canonical: boolean
  causal_chain: { upstream: unknown[]; downstream: unknown[] }
  reliance_level: string
  policy: string
  drift_status: string
  policy_hash: string
  causal_hash: string
  clearing_reference_url?: string
  billing_status?: string
}

export interface RelianceResponse {
  reliance_level: string
  reliability_score: number
  confirmations: number
  conflicts: number
}

export interface CausalResponse {
  upstream: unknown[]
  event: { event_id: string } | null
  downstream: unknown[]
}

export interface StabilityFromHeaders {
  stability_score: number
  policy_stability: number
  drift_rate: number
}

export async function verifyClearing(
  executionEventId: string,
  baseUrl: string = DEFAULT_BASE
): Promise<ClearingResponse> {
  const url = `${baseUrl.replace(/\/$/, '')}/api/public/clearing/${executionEventId}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Clearing failed: ${res.statusText}`)
  return res.json()
}

export async function getPolicy(
  executionEventId: string,
  baseUrl: string = DEFAULT_BASE
): Promise<string> {
  const c = await verifyClearing(executionEventId, baseUrl)
  return c.policy
}

export async function getReliance(
  executionEventId: string,
  baseUrl: string = DEFAULT_BASE
): Promise<RelianceResponse> {
  const url = `${baseUrl.replace(/\/$/, '')}/api/public/reliance/${executionEventId}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Reliance failed: ${res.statusText}`)
  return res.json()
}

export async function getCausalChain(
  executionEventId: string,
  baseUrl: string = DEFAULT_BASE
): Promise<CausalResponse> {
  const url = `${baseUrl.replace(/\/$/, '')}/api/public/causal/${executionEventId}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Causal chain failed: ${res.statusText}`)
  return res.json()
}

export async function getStabilityScore(
  executionEventId: string,
  baseUrl: string = DEFAULT_BASE
): Promise<StabilityFromHeaders> {
  const url = `${baseUrl.replace(/\/$/, '')}/api/public/clearing/${executionEventId}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Clearing failed: ${res.statusText}`)
  const stability_score = Number(res.headers.get('X-ExecutionOS-Stability-Score') ?? 0)
  const policy_stability = Number(res.headers.get('X-ExecutionOS-Policy-Stability') ?? 0)
  const drift_rate = Number(res.headers.get('X-ExecutionOS-Drift-Rate') ?? 0)
  return { stability_score, policy_stability, drift_rate }
}

export interface SnapshotResponse {
  stability_score: number
  drift_rate_30d: number
  reliance_level: string
  policy: string
  last_updated_at: string
}

export async function getSnapshot(
  subjectHash: string,
  baseUrl: string = DEFAULT_BASE
): Promise<SnapshotResponse> {
  const base = baseUrl.replace(/\/$/, '')
  const url = `${base}/api/public/snapshot/${encodeURIComponent(subjectHash)}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Snapshot failed: ${res.statusText}`)
  return res.json()
}

export function getBadgeUrl(
  executionEventId: string,
  baseUrl: string = DEFAULT_BASE
): string {
  const base = baseUrl.replace(/\/$/, '')
  return `${base}/api/public/badge/${executionEventId}`
}

export type ConsensusLevel = 'isolated' | 'multi-party' | 'converged' | 'widely_confirmed'

export async function getConsensusLevel(
  executionEventId: string,
  baseUrl: string = DEFAULT_BASE
): Promise<ConsensusLevel> {
  const url = `${baseUrl.replace(/\/$/, '')}/api/public/clearing/${executionEventId}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Clearing failed: ${res.statusText}`)
  const raw = res.headers.get('X-ExecutionOS-Consensus-Level') ?? 'isolated'
  if (raw === 'isolated' || raw === 'multi-party' || raw === 'converged' || raw === 'widely_confirmed') {
    return raw
  }
  return 'isolated'
}
