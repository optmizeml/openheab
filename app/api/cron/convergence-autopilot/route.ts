/**
 * ECOSYSTEM CONVERGENCE LAYER — Convergence Autopilot Cron
 * GET /api/cron/convergence-autopilot
 * Runs daily + on-demand to upgrade workflows based on convergence policy.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { computeConvergencePolicy } from '@/lib/convergence/convergence-engine'
import { applyConvergencePolicy, collectConvergenceMetrics } from '@/lib/convergence/workflow-autopilot'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export async function GET(request: NextRequest) {
  try {
    // Verify cron secret (if configured)
    const authHeader = request.headers.get('authorization')
    const cronSecret = process.env.CRON_SECRET
    
    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    
    const supabase = await createClient()
    
    // Get top N org/workflows by volume + violations
    const { data: workflows } = await supabase
      .from('verified_workflows')
      .select('organization_id, external_system, workflow_name')
      .limit(100) // Process top 100 workflows
    
    if (!workflows || workflows.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'No workflows to process',
        processed: 0,
      })
    }
    
    const results: Array<{
      organizationId: string
      externalSystem: string
      workflowName: string
      applied: boolean
      changes: string[]
      reasonCodes: string[]
    }> = []
    
    for (const workflow of workflows) {
      const w = workflow as any
      
      try {
        // Collect metrics
        const metrics = await collectConvergenceMetrics({
          organizationId: w.organization_id,
          externalSystem: w.external_system,
          workflowName: w.workflow_name,
        })
        
        // Compute policy
        const policy = computeConvergencePolicy({
          organizationId: w.organization_id,
          externalSystem: w.external_system,
          workflowName: w.workflow_name,
          metrics,
        })
        
        // Apply policy
        const result = await applyConvergencePolicy({
          organizationId: w.organization_id,
          externalSystem: w.external_system,
          workflowName: w.workflow_name,
          policy,
        })
        
        results.push({
          organizationId: w.organization_id,
          externalSystem: w.external_system,
          workflowName: w.workflow_name,
          applied: result.applied,
          changes: result.changes,
          reasonCodes: policy.reasonCodes,
        })
      } catch (e) {
        console.error(`[Convergence Autopilot] Failed for ${w.organization_id}/${w.external_system}/${w.workflow_name}:`, e)
      }
    }
    
    const appliedCount = results.filter(r => r.applied).length
    
    return NextResponse.json({
      success: true,
      processed: results.length,
      applied: appliedCount,
      results: results.slice(0, 10), // Return first 10 for visibility
    })
  } catch (e) {
    console.error('[Convergence Autopilot] Cron failed:', e)
    return NextResponse.json(
      {
        error: 'Convergence autopilot failed',
        message: (e as Error).message,
      },
      { status: 500 }
    )
  }
}
