export const dynamic = 'force-dynamic'
/**
 * Debug Bundle API
 * 
 * PHASE 7: Generate debug bundle for bug triage
 */

import { NextRequest, NextResponse } from 'next/server'
import { generateDebugBundle, formatDebugBundle, formatDebugBundleMarkdown } from '@/lib/executeos/debug-bundle'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const requestId = searchParams.get('requestId')
    const goalId = searchParams.get('goalId')
    const runId = searchParams.get('runId')
    const format = searchParams.get('format') || 'json' // 'json' or 'markdown'

    if (!requestId) {
      return NextResponse.json(
        { error: 'requestId is required' },
        { status: 400 }
      )
    }

    const bundle = await generateDebugBundle(requestId, goalId || undefined, runId || undefined)

    if (!bundle) {
      return NextResponse.json(
        { error: 'Debug bundle not found for requestId' },
        { status: 404 }
      )
    }

    if (format === 'markdown') {
      return new NextResponse(formatDebugBundleMarkdown(bundle), {
        headers: {
          'Content-Type': 'text/markdown',
        },
      })
    }

    return NextResponse.json(bundle)
  } catch (error: any) {
    console.error('Failed to generate debug bundle:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to generate debug bundle' },
      { status: 500 }
    )
  }
}
