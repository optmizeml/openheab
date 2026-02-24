/**
 * ATTESTATION & ENFORCEMENT LAYER - Attestation Lifecycle CRON
 * 
 * Expires old attestations and processes lifecycle events
 */

import { NextRequest, NextResponse } from 'next/server'
import { expireOldAttestations } from '@/lib/attestation/attestation-lifecycle'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export async function GET(request: NextRequest) {
  // Verify CRON secret
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    // Expire old attestations
    await expireOldAttestations()

    return NextResponse.json({
      success: true,
      message: 'Attestation lifecycle processed',
    })
  } catch (error) {
    console.error('Attestation Lifecycle CRON failed:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
