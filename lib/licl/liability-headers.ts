/**
 * LICL — Liability shift headers on all authority + delegation responses.
 * X-ExecutionOS-Liability: covered | not_covered | bypassed
 * X-ExecutionOS-Coverage-Amount: numeric
 * X-ExecutionOS-Policy-Version: text
 */

export const LIABILITY_HEADER_KEYS = {
  liability: 'X-ExecutionOS-Liability',
  coverageAmount: 'X-ExecutionOS-Coverage-Amount',
  policyVersion: 'X-ExecutionOS-Policy-Version',
} as const

export type LiabilityHeaderValue = 'covered' | 'not_covered' | 'bypassed'

export function buildLiabilityHeaders(props: {
  liability: LiabilityHeaderValue
  coverageAmount?: number
  policyVersion?: string
}): Record<string, string> {
  const h: Record<string, string> = {
    [LIABILITY_HEADER_KEYS.liability]: props.liability,
    [LIABILITY_HEADER_KEYS.coverageAmount]: String(props.coverageAmount ?? 0),
    [LIABILITY_HEADER_KEYS.policyVersion]: props.policyVersion ?? '',
  }
  return h
}

/**
 * Merge liability headers into an existing Response.
 */
export function applyLiabilityHeaders(
  res: Response,
  props: { liability: LiabilityHeaderValue; coverageAmount?: number; policyVersion?: string }
): Response {
  const headers = new Headers(res.headers)
  const h = buildLiabilityHeaders(props)
  for (const [k, v] of Object.entries(h)) headers.set(k, v)
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers })
}
