/**
 * Public receipt lookup — used by GET /api/public/receipt/[hash] and SSR page.
 * No PII, no amounts; state/finality/reliance/canonical and verify link only.
 */

import { createClient } from '@/lib/supabase/server'
import { getExecutionEvent, verifySignedPayload } from '@/lib/anchor/event-identity'

const EXECUTION_EVENT_ID_PATTERN = /^\d{8}-\d{6}-[A-Z0-9]{4}$/i

export interface PublicReceiptPayload {
  found: boolean
  type?: 'execution_event' | 'receipt'
  state?: { finality: string | null; canonical: boolean | null; reliance: string | null }
  execution_event_id?: string | null
  verify_event_url?: string | null
  signature_valid?: boolean | null
  message?: string
}

export async function getPublicReceiptPayload(rawHash: string): Promise<PublicReceiptPayload> {
  const raw = rawHash?.trim() ?? ''
  if (!raw) return { found: false, message: 'Missing receipt hash or event id' }

  if (EXECUTION_EVENT_ID_PATTERN.test(raw)) {
    const event = await getExecutionEvent(raw)
    if (!event.exists || !event.event) {
      return { found: false, message: 'Execution event not found' }
    }
    const signatureValid = event.event.signed_payload
      ? verifySignedPayload(event.event.signed_payload).valid
      : false
    return {
      found: true,
      type: 'execution_event',
      state: {
        finality: event.event.finality_level,
        canonical: true,
        reliance: event.event.reliance_level ?? null,
      },
      execution_event_id: event.event.execution_event_id,
      verify_event_url: `/verify/event/${event.event.execution_event_id}`,
      signature_valid: signatureValid,
    }
  }

  const supabase = await createClient()
  const { data: row } = await supabase
    .from('receipt_artifact_lookup')
    .select('execution_event_id, state_finality, state_canonical, state_reliance, verify_event_url, signature_valid')
    .eq('artifact_hash', raw)
    .single()

  if (!row) return { found: false, message: 'Receipt not found' }
  const r = row as any
  return {
    found: true,
    type: 'receipt',
    state: {
      finality: r.state_finality ?? null,
      canonical: r.state_canonical ?? null,
      reliance: r.state_reliance ?? null,
    },
    execution_event_id: r.execution_event_id ?? null,
    verify_event_url: r.verify_event_url ?? null,
    signature_valid: r.signature_valid ?? null,
  }
}
