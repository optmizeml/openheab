export const dynamic = 'force-dynamic'
/**
 * Manual Call Disposition Capture
 * 
 * PHASE 1A: Allows users to manually capture call outcomes
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { createClient } from '@/lib/supabase/server'
import { z } from 'zod'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

const dispositionSchema = z.object({
  callLogId: z.string().uuid(),
  disposition: z.enum([
    'answered', 'voicemail', 'busy', 'no-answer', 'failed', 'canceled',
    'interested', 'not-interested', 'callback-requested', 'wrong-number', 'do-not-call'
  ]),
  notes: z.string().optional(),
  followUpRequired: z.boolean().optional(),
  followUpDate: z.string().optional(),
  followUpNotes: z.string().optional(),
})

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }
    const { userId } = authResult

    const body = await request.json()
    const validated = dispositionSchema.parse(body)

    const supabase = await createClient()

    // Verify call log belongs to user
    const { data: callLog, error: fetchError } = await supabase
      .from('call_logs')
      .select('id, user_id')
      .eq('id', validated.callLogId)
      .single()

    if (fetchError || !callLog) {
      return NextResponse.json({ error: 'Call log not found' }, { status: 404 })
    }

    if (callLog.user_id !== userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
    }

    // Create or update disposition
    const { data: disposition, error: dispError } = await supabase
      .from('call_dispositions')
      .upsert({
        call_log_id: validated.callLogId,
        user_id: userId,
        disposition: validated.disposition,
        notes: validated.notes,
        follow_up_required: validated.followUpRequired || false,
        follow_up_date: validated.followUpDate || null,
        follow_up_notes: validated.followUpNotes || null,
        captured_by: 'user',
        captured_at: new Date().toISOString(),
      }, {
        onConflict: 'call_log_id',
      })
      .select()
      .single()

    if (dispError) {
      return NextResponse.json({ error: dispError.message }, { status: 500 })
    }

    // Update call log disposition
    await supabase
      .from('call_logs')
      .update({
        disposition: validated.disposition,
        notes: validated.notes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', validated.callLogId)

    return NextResponse.json({ success: true, disposition })
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid input', details: error.errors }, { status: 400 })
    }
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
