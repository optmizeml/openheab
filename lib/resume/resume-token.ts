/**
 * ExecutionOS v2.5 — Deep-link resume. Short-lived HMAC token. No org in payload.
 */

import { createHmac, timingSafeEqual } from 'crypto'

const TTL_MS = 5 * 60 * 1000 // 5 min

function getSecret(): string {
  const s = process.env.RESUME_TOKEN_SECRET || process.env.CRON_SECRET || process.env.CLEARING_PUBLIC_SECRET || ''
  return s || 'default-change-me'
}

export interface ResumePayload {
  task_id?: string | null
  execution_event_id?: string | null
  subject_hash: string
  subject_type: string
  subject_fingerprint: string
  intended_action: string
  exp: number
}

export function signResumeToken(payload: Omit<ResumePayload, 'exp'>): string {
  const exp = Date.now() + TTL_MS
  const data: ResumePayload = { ...payload, exp }
  const str = JSON.stringify(data)
  const sig = createHmac('sha256', getSecret()).update(str).digest('hex')
  return Buffer.from(JSON.stringify({ d: str, s: sig }), 'utf8').toString('base64url')
}

export function verifyResumeToken(token: string): ResumePayload | null {
  try {
    const raw = Buffer.from(token, 'base64url').toString('utf8')
    const { d, s } = JSON.parse(raw) as { d?: string; s?: string }
    if (!d || !s) return null
    const expected = createHmac('sha256', getSecret()).update(d).digest('hex')
    if (expected.length !== s.length || !timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(s, 'hex'))) return null
    const data = JSON.parse(d) as ResumePayload
    if (data.exp < Date.now()) return null
    return data
  } catch {
    return null
  }
}

export function buildResumeUrl(token: string, taskId?: string | null, executionEventId?: string | null): string {
  const params = new URLSearchParams()
  params.set('token', token)
  if (taskId) params.set('task', taskId)
  if (executionEventId) params.set('event', executionEventId)
  return `executionos://resume?${params.toString()}`
}
