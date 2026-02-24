export const dynamic = 'force-dynamic'
/**
 * Twilio Voicemail Callback Handler
 * 
 * PHASE 1A: Detects voicemail and updates call log
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData()
    const callSid = formData.get('CallSid') as string
    const recordingUrl = formData.get('RecordingUrl') as string
    const { searchParams } = new URL(request.url)
    const goalId = searchParams.get('goalId') || ''
    const runId = searchParams.get('runId') || ''

    if (!callSid) {
      return NextResponse.json({ error: 'CallSid required' }, { status: 400 })
    }

    const supabase = await createClient()

    // Update call log with voicemail detection
    const { error } = await supabase
      .from('call_logs')
      .update({
        voicemail_detected: true,
        disposition: 'voicemail',
        recording_url: recordingUrl || undefined,
        updated_at: new Date().toISOString(),
      })
      .eq('call_sid', callSid)

    if (error) {
      console.error('Failed to update call log with voicemail:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Emit event
    if (runId && goalId) {
      const { emitEvent } = await import('@/lib/executeos/engine')
      await emitEvent(runId, goalId, {
        kind: 'plan_step_completed',
        message: 'Voicemail detected and recorded',
        data: { callSid, recordingUrl },
      })
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('Voicemail callback error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
