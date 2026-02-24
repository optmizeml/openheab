/**
 * PHASE 4: Get activation stats
 */

import { NextRequest, NextResponse } from 'next/server'
import { getLatestActivationStats, getHesitationPoints } from '@/lib/analytics/funnel'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS: RouteClassification = 'INTERNAL_UI'

export async function GET(request: NextRequest) {
  // TODO: Add internal auth check
  // For now, allow access (should be restricted to internal users)
  
  const stats = await getLatestActivationStats()
  const hesitationPoints = await getHesitationPoints()
  
  // Get time to value median
  const supabase = await createClient()
  const { data: metrics } = await supabase
    .from('activation_metrics')
    .select('seconds_to_value')
    .not('seconds_to_value', 'is', null)
  
  const timesToValue = (metrics || [])
    .map(m => m.seconds_to_value)
    .filter((t): t is number => t !== null && t !== undefined)
    .sort((a, b) => a - b)
  
  const medianTimeToValue = timesToValue.length > 0
    ? timesToValue[Math.floor(timesToValue.length / 2)]
    : null
  
  return NextResponse.json({
    funnel: stats,
    hesitationPoints,
    timeToValue: {
      median: medianTimeToValue,
      medianFormatted: medianTimeToValue
        ? `${Math.floor(medianTimeToValue / 60)}m ${medianTimeToValue % 60}s`
        : null,
    },
  })
}
