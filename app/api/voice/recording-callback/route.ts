export const dynamic = 'force-dynamic'
/**
 * Twilio Recording Callback Handler
 * 
 * PHASE 1A: Updates call log with recording URL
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
    const recordingSid = formData.get('RecordingSid') as string

    if (!callSid || !recordingUrl) {
      return NextResponse.json({ error: 'CallSid and RecordingUrl required' }, { status: 400 })
    }

    const supabase = await createClient()

    // Get current proof bundle
    const { data: currentLog } = await supabase
      .from('call_logs')
      .select('proof_bundle')
      .eq('call_sid', callSid)
      .single()

    const proofBundle = currentLog?.proof_bundle || {}
    proofBundle.recordingUrl = recordingUrl

    // Update call log with recording
    const { error } = await supabase
      .from('call_logs')
      .update({
        recording_url: recordingUrl,
        recording_sid: recordingSid,
        updated_at: new Date().toISOString(),
        proof_bundle: proofBundle,
      })
      .eq('call_sid', callSid)

    if (error) {
      console.error('Failed to update call log with recording:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('Recording callback error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
