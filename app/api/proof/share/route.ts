/**
 * Track Proof Page Share
 * 
 * PHASE 6: Increment share count for proof pages
 */

import { NextRequest, NextResponse } from 'next/server'
import { trackProofPageShare } from '@/lib/executeos/distribution-engine'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const slug = searchParams.get('slug')

    if (!slug) {
      return NextResponse.json(
        { error: 'Slug is required' },
        { status: 400 }
      )
    }

    await trackProofPageShare(slug)

    return NextResponse.json({ success: true })
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to track share' },
      { status: 500 }
    )
  }
}
