/**
 * ECOSYSTEM CONVERSION LAYER - Trust Tier Calculation CRON
 * 
 * Periodically recalculate trust tiers for all organizations
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { calculateTrustTier } from '@/lib/ecosystem/trust-tiers'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export async function GET(request: NextRequest) {
  // Verify CRON secret
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = await createClient()

  try {
    // Get all organizations
    const { data: organizations } = await supabase
      .from('organizations')
      .select('id')
      .limit(100)

    if (!organizations || organizations.length === 0) {
      return NextResponse.json({ success: true, message: 'No organizations' })
    }

    const results: Record<string, any> = {}

    for (const org of organizations) {
      try {
        await calculateTrustTier(org.id)
        results[org.id] = { success: true }
      } catch (error) {
        results[org.id] = {
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        }
      }
    }

    return NextResponse.json({
      success: true,
      processed: organizations.length,
      results,
    })
  } catch (error) {
    console.error('Trust Tier Calculation CRON failed:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
