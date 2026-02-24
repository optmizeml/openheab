/**
 * API Routes for Proof Stories
 * 
 * GET /api/proof/story?runId=... - Get story for a run
 * POST /api/proof/story - Create/update story visibility
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const { searchParams } = new URL(request.url)
  const runId = searchParams.get('runId')
  const storyId = searchParams.get('id')

  if (!runId && !storyId) {
    return NextResponse.json({ error: 'runId or id required' }, { status: 400 })
  }

  const supabase = await createClient()
  
  let query = supabase
    .from('proof_stories')
    .select('*')
    .eq('user_id', userId)
  
  if (storyId) {
    query = query.eq('id', storyId)
  } else if (runId) {
    query = query.eq('run_id', runId)
  }
  
  const { data: story, error } = await query.single()
  
  if (error || !story) {
    return NextResponse.json({ error: 'Story not found' }, { status: 404 })
  }
  
  return NextResponse.json({ story })
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const body = await request.json()
  const { storyId, visibility } = body

  if (!storyId || !visibility) {
    return NextResponse.json({ error: 'storyId and visibility required' }, { status: 400 })
  }

  if (visibility !== 'private' && visibility !== 'link') {
    return NextResponse.json({ error: 'visibility must be "private" or "link"' }, { status: 400 })
  }

  const supabase = await createClient()
  
  const { data: story, error } = await supabase
    .from('proof_stories')
    .update({ visibility })
    .eq('id', storyId)
    .eq('user_id', userId)
    .select()
    .single()
  
  if (error || !story) {
    return NextResponse.json({ error: 'Failed to update story' }, { status: 500 })
  }
  
  return NextResponse.json({ story })
}
