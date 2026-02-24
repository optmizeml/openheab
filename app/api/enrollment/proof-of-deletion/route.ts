/**
 * ADOPTION PACK — Proof-of-Deletion Endpoint
 * 
 * GET /api/enrollment/proof-of-deletion?org=&system=
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { generateProofOfDeletion } from '@/lib/standard/proof-of-deletion'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const searchParams = request.nextUrl.searchParams
    const organizationId = searchParams.get('org') || searchParams.get('organization_id')
    const externalSystem = searchParams.get('system') || searchParams.get('external_system')

    if (!organizationId || !externalSystem) {
      return NextResponse.json(
        { error: 'Missing org and system parameters' },
        { status: 400 }
      )
    }

    // Get deletion metrics from database (if stored)
    // For now, return a template that can be filled by CLI scan
    const scanResult = {
      cronJobs: [],
      pollingLoops: [],
      reconciliationCode: [],
      workflowEngines: [],
      retryLogic: [],
      estimatedLinesRemoved: 0,
      filesToDelete: [],
    }

    // Check if we have stored scan results
    const { data: storedScan } = await supabase
      .from('deletion_scans')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('external_system', externalSystem)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (storedScan) {
      scanResult.cronJobs = storedScan.cron_jobs || []
      scanResult.pollingLoops = storedScan.polling_loops || []
      scanResult.reconciliationCode = storedScan.reconciliation_code || []
      scanResult.workflowEngines = storedScan.workflow_engines || []
      scanResult.retryLogic = storedScan.retry_logic || []
      scanResult.estimatedLinesRemoved = storedScan.estimated_lines_removed || 0
      scanResult.filesToDelete = storedScan.files_to_delete || []
    }

    // Check replay determinism and idempotency (would be verified by actual tests)
    const replayDeterminismPassed = storedScan?.replay_determinism_passed ?? false
    const idempotencyPassed = storedScan?.idempotency_passed ?? false

    // Calculate canonical reference coverage
    const { data: canonicalStates } = await supabase
      .from('execution_events')
      .select('id', { count: 'exact' })
      .eq('organization_id', organizationId)
      .not('execution_event_id', 'is', null)

    const { data: totalStates } = await supabase
      .from('authoritative_states')
      .select('id', { count: 'exact' })
      .eq('organization_id', organizationId)

    const canonicalReferenceCoverage =
      totalStates && totalStates.length > 0
        ? (canonicalStates?.length || 0) / totalStates.length
        : 0

    const proof = await generateProofOfDeletion({
      organizationId,
      externalSystem,
      scanResult,
      replayDeterminismPassed,
      idempotencyPassed,
      canonicalReferenceCoverage,
    })

    return NextResponse.json(proof)
  } catch (e) {
    console.error('[Proof-of-Deletion] Failed:', e)
    return NextResponse.json(
      { error: 'Failed to generate proof', message: (e as Error).message },
      { status: 500 }
    )
  }
}
