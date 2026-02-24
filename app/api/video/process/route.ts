export const dynamic = 'force-dynamic'
/**
 * Video Processing API
 * 
 * PHASE 17 — MULTIMODAL PIPELINE (VIDEO)
 * 
 * Processes video from URL
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { processVideo } from '@/lib/executeos/media/video'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const runtime = 'nodejs'
export const maxDuration = 600 // 10 minutes for processing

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
    const { videoUrl, options } = body

    if (!videoUrl) {
      return NextResponse.json({ error: 'videoUrl required' }, { status: 400 })
    }

    // Process video
    const result = await processVideo(videoUrl, user.id, options)

    return NextResponse.json({
      processingId: result.processing.id,
      summary: result.processing.summary,
      keyframes: result.processing.keyframes,
      scenes: result.processing.scenes,
      timeline: result.processing.timeline,
      sop: result.processing.sop,
      risks: result.processing.risks,
      proofBundle: result.proofBundle,
    })
  } catch (error: any) {
    console.error('Video processing error:', error)
    return NextResponse.json(
      { error: error.message || 'Processing failed' },
      { status: 500 }
    )
  }
}
