export const dynamic = 'force-dynamic'
/**
 * Get Transcript API
 * 
 * PHASE 16 — MULTIMODAL PIPELINE (AUDIO)
 * 
 * Retrieves transcript and action items
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getTranscript, getActionItemsForTranscript } from '@/lib/executeos/media/audio'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const runtime = 'nodejs'

export async function GET(
  request: NextRequest,
  { params }: { params: { transcriptId: string } }
) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const transcript = await getTranscript(params.transcriptId)

    if (!transcript) {
      return NextResponse.json({ error: 'Transcript not found' }, { status: 404 })
    }

    // Verify ownership
    if (transcript.userId !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Get action items
    const actionItems = await getActionItemsForTranscript(params.transcriptId)

    return NextResponse.json({
      transcript,
      actionItems,
    })
  } catch (error: any) {
    console.error('Get transcript error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to get transcript' },
      { status: 500 }
    )
  }
}
