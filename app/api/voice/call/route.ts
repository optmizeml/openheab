/**
 * Initiate Phone Call API
 * 
 * PHASE 1A: API route to initiate calls
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { phoneCall } from '@/lib/executeos/capabilities/voice'
import { z } from 'zod'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

const callSchema = z.object({
  goalId: z.string().uuid(),
  runId: z.string().uuid(),
  stepId: z.string(),
  to: z.string(),
  from: z.string().optional(),
  script: z.string(),
  gatherDtmf: z.boolean().optional(),
  dtmfMaxDigits: z.number().optional(),
  dtmfTimeout: z.number().optional(),
  detectVoicemail: z.boolean().optional(),
  record: z.boolean().optional(),
  maxDuration: z.number().optional(),
})

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireAuth(request)
    if (authResult instanceof NextResponse) {
      return authResult
    }
    const { userId } = authResult

    const body = await request.json()
    const validated = callSchema.parse(body)

    const context = {
      goalId: validated.goalId,
      runId: validated.runId,
      userId,
      stepId: validated.stepId,
    }

    const result = await phoneCall.execute(context, {
      to: validated.to,
      from: validated.from,
      script: validated.script,
      gatherDtmf: validated.gatherDtmf,
      dtmfMaxDigits: validated.dtmfMaxDigits,
      dtmfTimeout: validated.dtmfTimeout,
      detectVoicemail: validated.detectVoicemail,
      record: validated.record,
      maxDuration: validated.maxDuration,
    })

    return NextResponse.json({ success: true, result })
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid input', details: error.errors }, { status: 400 })
    }
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
