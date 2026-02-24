export const dynamic = 'force-dynamic'
/**
 * Get Video Processing API
 * 
 * PHASE 17 — MULTIMODAL PIPELINE (VIDEO)
 * 
 * Retrieves video processing results
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getVideoProcessing } from '@/lib/executeos/media/video'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const runtime = 'nodejs'

export async function GET(
  request: NextRequest,
  { params }: { params: { processingId: string } }
) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const processing = await getVideoProcessing(params.processingId)

    if (!processing) {
      return NextResponse.json({ error: 'Processing not found' }, { status: 404 })
    }

    // Verify ownership
    if (processing.userId !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    return NextResponse.json({
      processing,
    })
  } catch (error: any) {
    console.error('Get video processing error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to get processing' },
      { status: 500 }
    )
  }
}
