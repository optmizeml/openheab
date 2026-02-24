/**
 * PART 3: Immediately Run Detection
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

  const supabase = await createClient()
  
  // Get user's active guards
  const { data: guards } = await supabase
    .from('responsibilities')
    .select('goal_id')
    .eq('user_id', userId)
    .in('state', ['pre_validation', 'stable', 'scaling'])
  
  if (!guards || guards.length === 0) {
    return NextResponse.json({ error: 'No guards found' }, { status: 400 })
  }
  
  // Trigger execution for each guard
  const { executeGoal } = await import('@/lib/executeos/engine')
  const runIds = []
  
  for (const guard of guards) {
    if (guard.goal_id) {
      try {
        const runId = await executeGoal(
          userId,
          'CUSTOM_EXECUTION',
          {
            intentText: 'Check accounts for issues',
            constraints: {},
          }
        )
        runIds.push(runId)
      } catch (error) {
        console.error('Failed to trigger detection:', error)
      }
    }
  }
  
  return NextResponse.json({
    success: true,
    runIds,
  })
}
