export const dynamic = 'force-dynamic'
/**
 * Twilio Status Callback Handler
 * 
 * PHASE 1A: Updates call log when call status changes
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData()
    const callSid = formData.get('CallSid') as string
    const callStatus = formData.get('CallStatus') as string
    const callDuration = formData.get('CallDuration') ? parseInt(formData.get('CallDuration') as string) : null
    const answeredAt = formData.get('Timestamp') as string | null

    if (!callSid) {
      return NextResponse.json({ error: 'CallSid required' }, { status: 400 })
    }

    const supabase = await createClient()

    // Update call log
    const updateData: any = {
      status: callStatus.toLowerCase().replace('-', '_'),
      updated_at: new Date().toISOString(),
    }

    if (callStatus === 'in-progress' && answeredAt) {
      updateData.answered_at = answeredAt
    }

    if (callStatus === 'completed' && callDuration) {
      updateData.ended_at = new Date().toISOString()
      updateData.duration = callDuration
      updateData.disposition = 'answered'
    } else if (callStatus === 'busy') {
      updateData.disposition = 'busy'
    } else if (callStatus === 'no-answer') {
      updateData.disposition = 'no-answer'
    } else if (callStatus === 'failed') {
      updateData.disposition = 'failed'
    } else if (callStatus === 'canceled') {
      updateData.disposition = 'canceled'
    }

    const { error } = await supabase
      .from('call_logs')
      .update(updateData)
      .eq('call_sid', callSid)

    if (error) {
      console.error('Failed to update call log:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Return TwiML response (Twilio expects this)
    return new NextResponse('<?xml version="1.0" encoding="UTF-8"?><Response></Response>', {
      headers: {
        'Content-Type': 'text/xml',
      },
    })
  } catch (error: any) {
    console.error('Status callback error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
