export const dynamic = 'force-dynamic'
/**
 * Sandbox Execution API
 * 
 * PHASE 18 — SECURE CODE SANDBOX + VERIFIED OUTPUTS
 * 
 * Execute code in secure sandbox
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { executeInSandbox, verifyClaimsWithCode, type SandboxRuntime } from '@/lib/executeos/sandbox/index'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const runtime = 'nodejs'
export const maxDuration = 60 // 1 minute for execution

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { code, runtime, stdin, timeout, memoryLimit, verifyClaim } = body

    if (!code || !runtime) {
      return NextResponse.json(
        { error: 'code and runtime are required' },
        { status: 400 }
      )
    }

    if (runtime !== 'python' && runtime !== 'node') {
      return NextResponse.json(
        { error: 'runtime must be python or node' },
        { status: 400 }
      )
    }

    // If verifyClaim is provided, use verification mode
    if (verifyClaim) {
      const result = await verifyClaimsWithCode(
        verifyClaim.claim,
        verifyClaim.code || code,
        runtime as SandboxRuntime,
        user.id
      )

      return NextResponse.json({
        verified: result.verified,
        explanation: result.explanation,
        result: {
          run: result.result.run,
          artifacts: result.result.artifacts,
          proofBundle: result.result.proofBundle,
        },
      })
    }

    // Regular execution
    const result = await executeInSandbox(code, runtime as SandboxRuntime, user.id, {
      stdin,
      timeout,
      memoryLimit,
    })

    return NextResponse.json({
      run: result.run,
      artifacts: result.artifacts,
      proofBundle: result.proofBundle,
    })
  } catch (error: any) {
    console.error('Sandbox execution error:', error)
    return NextResponse.json(
      { error: error.message || 'Execution failed' },
      { status: 500 }
    )
  }
}
