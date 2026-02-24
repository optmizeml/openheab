/**
 * PART 8: Get responsibility importance scores for pause ordering
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { calculateAllResponsibilityImportance } from '@/lib/executeos/responsibility-importance'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const supabase = await createClient()
  
  // Get user's active guards
  const { data: guards } = await supabase
    .from('responsibilities')
    .select('id, outcome, domain, state')
    .eq('user_id', userId)
    .in('state', ['stable', 'scaling', 'under_converting'])
  
  if (!guards || guards.length === 0) {
    return NextResponse.json({ guards: [] })
  }
  
  // Calculate importance for each guard
  const { calculateAllResponsibilityImportance } = await import('@/lib/executeos/responsibility-importance')
  const allImportance = await calculateAllResponsibilityImportance(userId)
  
  const guardsWithImportance = guards.map((guard) => {
    const importance = allImportance.find(i => i.responsibilityId === guard.id)
    return {
      id: guard.id,
      outcome: guard.outcome,
      importanceScore: importance?.importanceScore || 0,
    }
  })
  
  return NextResponse.json({
    guards: guardsWithImportance,
  })
}
