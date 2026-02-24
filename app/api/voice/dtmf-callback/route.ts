export const dynamic = 'force-dynamic'
/**
 * Twilio DTMF Callback Handler
 * 
 * PHASE 1A: Captures DTMF input from call
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData()
    const callSid = formData.get('CallSid') as string
    const digits = formData.get('Digits') as string
    const { searchParams } = new URL(request.url)
    const goalId = searchParams.get('goalId') || ''
    const runId = searchParams.get('runId') || ''

    if (!callSid || !digits) {
      return NextResponse.json({ error: 'CallSid and Digits required' }, { status: 400 })
    }

    const supabase = await createClient()

    // Update call log with DTMF input
    const { error } = await supabase
      .from('call_logs')
      .update({
        dtmf_input: digits,
        updated_at: new Date().toISOString(),
      })
      .eq('call_sid', callSid)

    if (error) {
      console.error('Failed to update call log with DTMF:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Emit event
    if (runId && goalId) {
      const { emitEvent } = await import('@/lib/executeos/engine')
      await emitEvent(runId, goalId, {
        kind: 'plan_step_completed',
        message: `DTMF input received: ${digits}`,
        data: { callSid, digits },
      })
    }

    // Return TwiML response
    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="alice">Thank you. I received ${digits}.</Say>
  <Pause length="1"/>
  <Say voice="alice">Is there anything else I can help you with?</Say>
</Response>`

    return new NextResponse(twiml, {
      headers: {
        'Content-Type': 'text/xml',
      },
    })
  } catch (error: any) {
    console.error('DTMF callback error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
