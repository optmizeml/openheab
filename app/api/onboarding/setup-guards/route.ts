/**
 * PART 3: Setup Guards for New User
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const body = await request.json()
  const { watchTypes } = body

  if (!Array.isArray(watchTypes) || watchTypes.length === 0) {
    return NextResponse.json({ error: 'watchTypes array required' }, { status: 400 })
  }

  const supabase = await createClient()
  
  // Map watch types to guard outcomes
  const guardMap: Record<string, { outcome: string; domain: string }> = {
    'subscriptions': {
      outcome: 'Watch for recurring subscription charges and cancel unwanted ones',
      domain: 'business',
    },
    'charges': {
      outcome: 'Detect and prevent unexpected charges',
      domain: 'business',
    },
    'refunds': {
      outcome: 'Collect refunds automatically when eligible',
      domain: 'business',
    },
    'invoices': {
      outcome: 'Collect and organize invoices automatically',
      domain: 'business',
    },
  }
  
  const createdGuards = []
  
  for (const watchType of watchTypes) {
    const config = guardMap[watchType]
    if (!config) continue
    
    // Create goal
    const { data: goal, error: goalError } = await supabase
      .from('goals')
      .insert({
        user_id: userId,
        intent_text: config.outcome,
        type: 'CUSTOM_EXECUTION',
        status: 'pending',
        domain: config.domain,
      })
      .select()
      .single()
    
    if (goalError || !goal) {
      console.error('Failed to create goal:', goalError)
      continue
    }
    
    // Create guard (responsibility)
    const { data: guard, error: guardError } = await supabase
      .from('responsibilities')
      .insert({
        user_id: userId,
        goal_id: goal.id,
        outcome: config.outcome,
        domain: config.domain,
        state: 'pre_validation',
        cadence: 'forever',
      })
      .select()
      .single()
    
    if (guardError || !guard) {
      console.error('Failed to create guard:', guardError)
      continue
    }
    
    createdGuards.push(guard.id)
  }
  
  return NextResponse.json({
    success: true,
    guardIds: createdGuards,
  })
}
