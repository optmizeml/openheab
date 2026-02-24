export const dynamic = 'force-dynamic'
/**
 * Audio Processing API
 * 
 * PHASE 16 — MULTIMODAL PIPELINE (AUDIO)
 * 
 * Processes audio from URL (for external audio sources)
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { processAudio } from '@/lib/executeos/media/audio'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const runtime = 'nodejs'
export const maxDuration = 300 // 5 minutes for processing

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { audioUrl, options } = body

    if (!audioUrl) {
      return NextResponse.json({ error: 'audioUrl required' }, { status: 400 })
    }

    // Process audio
    const result = await processAudio(audioUrl, user.id, options)

    return NextResponse.json({
      transcriptId: result.transcript.id,
      transcript: result.transcript.transcript,
      summary: result.transcript.summary,
      actionItems: result.transcript.actionItems,
      proofBundle: result.proofBundle,
    })
  } catch (error: any) {
    console.error('Audio processing error:', error)
    return NextResponse.json(
      { error: error.message || 'Processing failed' },
      { status: 500 }
    )
  }
}
