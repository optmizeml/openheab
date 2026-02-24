/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Event Logging
 * Records connector events for audit. PII-safe; redact secrets.
 */

import { createClient } from '@/lib/supabase/server'
import type { ConnectorEventType } from './types'

/** Redact keys that may contain secrets. */
function redactDetail(detail: Record<string, unknown>): Record<string, unknown> {
  const out = { ...detail }
  const redactKeys = ['token', 'secret', 'password', 'code', 'refresh_token', 'access_token']
  for (const key of Object.keys(out)) {
    if (redactKeys.some((r) => key.toLowerCase().includes(r))) {
      out[key] = '[REDACTED]'
    }
  }
  return out
}

/**
 * Record connector event. connectionId may be null only for event_type 'oauth_start'.
 */
export async function recordConnectorEvent(
  connectionId: string | null,
  eventType: ConnectorEventType,
  detail: Record<string, unknown> = {}
): Promise<void> {
  const supabase = await createClient()
  const safe = redactDetail(detail)

  await supabase.from('connector_events').insert({
    connection_id: connectionId,
    event_type: eventType,
    detail_json: safe,
    created_at: new Date().toISOString(),
  })
}
