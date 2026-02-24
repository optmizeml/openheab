/**
 * PHASE 1: Check Execution Status
 */

import { NextRequest, NextResponse } from 'next/server'
import { authenticateAPIRequest, logAPIRequest } from '@/lib/integrations/api-middleware'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const startTime = Date.now()
  
  // Authenticate
  const auth = await authenticateAPIRequest(request)
  if (auth.response) {
    return auth.response
  }
  const { apiKey } = auth
  
  const runId = params.id
  const supabase = await createClient()
  
  // Get run
  const { data: run } = await supabase
    .from('execution_runs')
    .select(`
      id,
      status,
      started_at,
      ended_at,
      metadata,
      goals!inner(organization_id, intent_text)
    `)
    .eq('id', runId)
    .single()
  
  if (!run) {
    await logAPIRequest(apiKey.id, `/api/v1/status/${runId}`, 'GET', 404, startTime)
    return NextResponse.json(
      { error: 'Run not found' },
      { status: 404 }
    )
  }
  
  // Verify organization ownership
  const goal = (run as any).goals
  if (goal.organization_id !== apiKey.organizationId) {
    await logAPIRequest(apiKey.id, `/api/v1/status/${runId}`, 'GET', 403, startTime)
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 403 }
    )
  }
  
  const metadata = (run.metadata || {}) as Record<string, unknown>
  
  await logAPIRequest(apiKey.id, `/api/v1/status/${runId}`, 'GET', 200, startTime)
  
  return NextResponse.json({
    id: run.id,
    status: run.status,
    startedAt: run.started_at,
    endedAt: run.ended_at || undefined,
    terminal: metadata.terminal || undefined,
    proofAnchorCount: metadata.proof_anchor_count || 0,
    intent: goal.intent_text,
  })
}
