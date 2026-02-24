/**
 * ExecutionOS v2.4 — Drift alerts webhook. When drift_status becomes diverged, POST with retry.
 * No PII. Exponential backoff.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

const MAX_RETRIES = 4
const BASE_MS = 1000

export interface DriftWebhookPayload {
  subject_hash: string
  drift_status: string
  policy: string
  timestamp: string
}

async function postWithRetry(url: string, payload: DriftWebhookPayload): Promise<boolean> {
  let lastErr: Error | null = null
  for (let i = 0; i < MAX_RETRIES; i++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (res.ok) return true
      lastErr = new Error(`HTTP ${res.status}`)
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e))
    }
    if (i < MAX_RETRIES - 1) {
      await new Promise((r) => setTimeout(r, BASE_MS * Math.pow(2, i)))
    }
  }
  if (lastErr) console.error('[DriftWebhook]', url, lastErr.message)
  return false
}

/**
 * If org has drift webhook and subject newly diverged, update last_reported and fire webhook.
 * Call from clearing when finalDriftStatus === 'diverged' and organization_id present.
 */
export async function maybeSendDriftWebhook(
  supabase: SupabaseClient,
  organizationId: string,
  subjectHash: string,
  policy: string
): Promise<void> {
  const { data: webhook } = await supabase
    .from('org_drift_webhooks')
    .select('webhook_url')
    .eq('organization_id', organizationId)
    .maybeSingle()
  if (!webhook?.webhook_url) return

  const { data: last } = await supabase
    .from('subject_drift_last_reported')
    .select('last_drift_status, last_webhook_at')
    .eq('subject_hash', subjectHash)
    .maybeSingle()

  const wasDiverged = last?.last_drift_status === 'diverged'
  const now = new Date().toISOString()

  if (wasDiverged) return

  const payload: DriftWebhookPayload = {
    subject_hash: subjectHash,
    drift_status: 'diverged',
    policy,
    timestamp: now,
  }
  const ok = await postWithRetry(webhook.webhook_url, payload)
  await supabase
    .from('subject_drift_last_reported')
    .upsert(
      {
        subject_hash: subjectHash,
        last_drift_status: 'diverged',
        last_webhook_at: ok ? now : null,
        updated_at: now,
      },
      { onConflict: 'subject_hash' }
    )
}

/**
 * Call from clearing to persist current drift state so next time we can detect transition to diverged.
 */
export async function recordCurrentDriftState(
  supabase: SupabaseClient,
  subjectHash: string,
  driftStatus: string
): Promise<void> {
  const now = new Date().toISOString()
  await supabase
    .from('subject_drift_last_reported')
    .upsert(
      { subject_hash: subjectHash, last_drift_status: driftStatus, updated_at: now },
      { onConflict: 'subject_hash' }
    )
}
