/**
 * Call Summarization
 * 
 * PHASE 1A: AI-generated call summaries
 */

import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'

export interface CallSummary {
  summary: string
  keyPoints: string[]
  nextSteps: string[]
  sentiment: 'positive' | 'neutral' | 'negative'
}

/**
 * Generate AI summary of call
 */
export async function summarizeCall(callLogId: string): Promise<CallSummary> {
  const supabase = await createClient()

  // Get call log with all data
  const { data: callLog, error } = await supabase
    .from('call_logs')
    .select('*')
    .eq('id', callLogId)
    .single()

  if (error || !callLog) {
    throw new Error(`Call log not found: ${error?.message}`)
  }

  // Build context for summarization
  const context = {
    phoneNumber: callLog.phone_number,
    status: callLog.status,
    disposition: callLog.disposition,
    duration: callLog.duration,
    ttsScript: callLog.tts_script,
    dtmfInput: callLog.dtmf_input,
    voicemailDetected: callLog.voicemail_detected,
    notes: callLog.notes,
  }

  // Use OpenAI to generate summary
  const openai = getOpenAIClient()
  const prompt = `Summarize this phone call:

Phone: ${context.phoneNumber}
Status: ${context.status}
Disposition: ${context.disposition || 'unknown'}
Duration: ${context.duration || 0} seconds
Script: ${context.ttsScript}
DTMF Input: ${context.dtmfInput || 'none'}
Voicemail: ${context.voicemailDetected ? 'yes' : 'no'}
Notes: ${context.notes || 'none'}

Provide:
1. A brief summary (2-3 sentences)
2. Key points discussed (bullet list)
3. Next steps or follow-up needed (bullet list)
4. Overall sentiment (positive/neutral/negative)

Return as JSON:
{
  "summary": "...",
  "keyPoints": ["...", "..."],
  "nextSteps": ["...", "..."],
  "sentiment": "positive|neutral|negative"
}`

  const response = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      {
        role: 'system',
        content: 'You are a call summarization expert. Generate concise, actionable summaries of phone calls.',
      },
      {
        role: 'user',
        content: prompt,
      },
    ],
    temperature: 0.3,
    response_format: { type: 'json_object' },
  })

  const summary = JSON.parse(response.choices[0]?.message?.content || '{}') as CallSummary

  // Update call log with summary
  await supabase
    .from('call_logs')
    .update({
      summary: summary.summary,
      updated_at: new Date().toISOString(),
    })
    .eq('id', callLogId)

  return summary
}
