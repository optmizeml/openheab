export const dynamic = 'force-dynamic'
/**
 * Twilio Transcription Callback Handler
 * 
 * PHASE 1A: Captures voicemail transcription
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData()
    const callSid = formData.get('CallSid') as string
    const transcriptionText = formData.get('TranscriptionText') as string
    const transcriptionUrl = formData.get('TranscriptionUrl') as string

    if (!callSid || !transcriptionText) {
      return NextResponse.json({ error: 'CallSid and TranscriptionText required' }, { status: 400 })
    }

    const supabase = await createClient()

    // Get current metadata
    const { data: currentLog } = await supabase
      .from('call_logs')
      .select('metadata')
      .eq('call_sid', callSid)
      .single()

    const metadata = currentLog?.metadata || {}
    metadata.transcriptionUrl = transcriptionUrl

    // Update call log with transcription
    const { error } = await supabase
      .from('call_logs')
      .update({
        notes: transcriptionText,
        updated_at: new Date().toISOString(),
        metadata: metadata,
      })
      .eq('call_sid', callSid)

    if (error) {
      console.error('Failed to update call log with transcription:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('Transcription callback error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
