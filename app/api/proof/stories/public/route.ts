/**
 * PART 2: Get public proof stories for landing page
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams
  const limit = parseInt(searchParams.get('limit') || '3')

  const supabase = await createClient()
  
  // Get public proof stories (visibility = 'link')
  const { data: stories, error } = await supabase
    .from('proof_stories')
    .select('id, headline, summary, impact_value')
    .eq('visibility', 'link')
    .order('created_at', { ascending: false })
    .limit(limit)
  
  if (error) {
    console.error('Failed to fetch public proof stories:', error)
    return NextResponse.json({ stories: [] })
  }
  
  return NextResponse.json({
    stories: stories || [],
  })
}
