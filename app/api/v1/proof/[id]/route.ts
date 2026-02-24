/**
 * PHASE 1: Retrieve Proof Artifact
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
  
  // Get run and verify ownership
  const { data: run } = await supabase
    .from('execution_runs')
    .select(`
      id,
      metadata,
      goals!inner(organization_id)
    `)
    .eq('id', runId)
    .single()
  
  if (!run) {
    await logAPIRequest(apiKey.id, `/api/v1/proof/${runId}`, 'GET', 404, startTime)
    return NextResponse.json(
      { error: 'Run not found' },
      { status: 404 }
    )
  }
  
  const goal = (run as any).goals
  if (goal.organization_id !== apiKey.organizationId) {
    await logAPIRequest(apiKey.id, `/api/v1/proof/${runId}`, 'GET', 403, startTime)
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 403 }
    )
  }
  
  // Get proof events
  const { data: events } = await supabase
    .from('execution_events')
    .select('kind, message, data_json')
    .eq('run_id', runId)
    .in('kind', ['plan_step_completed', 'execution_completed'])
    .order('created_at', { ascending: true })
  
  // Get proof story if available
  const { data: story } = await supabase
    .from('proof_stories')
    .select('*')
    .eq('run_id', runId)
    .single()
  
  const metadata = (run.metadata || {}) as Record<string, unknown>
  
  await logAPIRequest(apiKey.id, `/api/v1/proof/${runId}`, 'GET', 200, startTime)
  
  return NextResponse.json({
    runId: run.id,
    proofAnchors: events?.filter(e => {
      const data = (e.data_json || {}) as Record<string, unknown>
      return data.proofAnchors && Array.isArray(data.proofAnchors) && data.proofAnchors.length > 0
    }).map(e => ({
      kind: e.kind,
      message: e.message,
      anchors: (e.data_json as any)?.proofAnchors || [],
    })) || [],
    proofStory: story ? {
      headline: story.headline,
      summary: story.summary,
      impactValue: story.impact_value,
    } : undefined,
    terminal: metadata.terminal,
    verified: metadata.terminal === 'COMPLETE_WITH_PROOF',
  })
}
