export const dynamic = 'force-dynamic'
/**
 * Get Sandbox Run API
 * 
 * PHASE 18 — SECURE CODE SANDBOX + VERIFIED OUTPUTS
 * 
 * Retrieve sandbox run and artifacts
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getSandboxRun, getSandboxArtifacts } from '@/lib/executeos/sandbox/index'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const runtime = 'nodejs'

export async function GET(
  request: NextRequest,
  { params }: { params: { runId: string } }
) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const run = await getSandboxRun(params.runId)

    if (!run) {
      return NextResponse.json({ error: 'Run not found' }, { status: 404 })
    }

    // Verify ownership
    if (run.userId !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Get artifacts
    const artifacts = await getSandboxArtifacts(params.runId)

    return NextResponse.json({
      run,
      artifacts,
    })
  } catch (error: any) {
    console.error('Get sandbox run error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to get run' },
      { status: 500 }
    )
  }
}
