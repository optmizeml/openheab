/**
 * PROTOCOL / STANDARDIZATION ENGINE - Protocol Specs API
 */

import { NextRequest, NextResponse } from 'next/server'
import { getActiveProtocolSpecs } from '@/lib/protocol/protocol-spec'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const

export async function GET(request: NextRequest) {
  try {
    const category = request.nextUrl.searchParams.get('category') as any

    const specs = await getActiveProtocolSpecs(category)

    return NextResponse.json({
      success: true,
      specs,
    })
  } catch (error) {
    console.error('Failed to get protocol specs:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
