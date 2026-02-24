/**
 * V6 — Replay Safety
 * execution_token must be single-use
 */

import { createServiceClient } from '@/lib/supabase/service'

/**
 * Check if execution_token has been used (single-use enforcement)
 */
export async function isExecutionTokenUsed(
  executionToken: string
): Promise<boolean> {
  const service = createServiceClient()
  
  const { data } = await service
    .from('execution_tokens_used')
    .select('id')
    .eq('execution_token', executionToken)
    .limit(1)
    .maybeSingle()
  
  return !!data
}

/**
 * Mark execution_token as used (single-use enforcement)
 */
export async function markExecutionTokenUsed(
  executionToken: string,
  executionEventId?: string
): Promise<void> {
  const service = createServiceClient()
  
  try {
    await service
      .from('execution_tokens_used')
      .insert({
        execution_token: executionToken,
        execution_event_id: executionEventId,
      })
  } catch { /* Ignore duplicate errors (already used) */ }
  
  // Store token usage in a dedicated table or execution_events
  try {
    await service
      .from('execution_events')
      .update({ execution_token_used: true })
      .eq('execution_event_id', executionEventId)
  } catch {}
}
