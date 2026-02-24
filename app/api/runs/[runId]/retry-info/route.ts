/**
 * Get retry information for a run
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(
  request: NextRequest,
  { params }: { params: { runId: string } }
) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const runId = params.runId
  const supabase = await createClient()
  
  // Get run metadata
  const { data: run } = await supabase
    .from('execution_runs')
    .select('metadata, goal_id')
    .eq('id', runId)
    .single()
  
  if (!run) {
    return NextResponse.json({ error: 'Run not found' }, { status: 404 })
  }
  
  // Verify ownership
  const { data: goal } = await supabase
    .from('goals')
    .select('user_id, organization_id')
    .eq('id', run.goal_id)
    .single()
  
  if (!goal || (goal.user_id !== userId && !goal.organization_id)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }
  
  const metadata = (run.metadata || {}) as Record<string, unknown>
  
  // Extract retry info from metadata
  const retryAttempts = (metadata.retryAttempts as number) || 0
  const fallbacksAttempted = (metadata.fallbacksAttempted as string[]) || []
  const nextRetryAt = metadata.nextRetryAt as string | undefined
  const maxRetries = (metadata.maxRetries as number) || 3
  
  return NextResponse.json({
    retryAttempts,
    fallbacksAttempted,
    nextRetryAt,
    maxRetries,
  })
}
