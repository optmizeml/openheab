/**
 * Persist IntentEnvelope to intent_events table (Step 1).
 */

import type { IntentEnvelope } from './intent-envelope'
import type { SupabaseClient } from '@supabase/supabase-js'

export async function persistIntentEnvelope(
  supabase: SupabaseClient,
  userId: string,
  envelope: IntentEnvelope,
  options?: { goalId?: string; runId?: string }
): Promise<void> {
  await supabase.from('intent_events').insert({
    user_id: userId,
    client_action_id: envelope.clientActionId,
    source: envelope.source,
    user_text: envelope.userText ?? '',
    normalized_text: envelope.normalizedText ?? null,
    thread_id: envelope.threadId ?? null,
    goal_id: options?.goalId ?? envelope.goalId ?? null,
    run_id: options?.runId ?? envelope.runId ?? null,
    ui_context: envelope.uiContext ?? {},
    timestamp: envelope.timestamp,
    confidence_dial_setting: envelope.confidenceDialSetting ?? null,
    autopilot_mode: envelope.autopilotMode ?? null,
    strict_mode: envelope.strictMode ?? false,
  })
}
