export const dynamic = 'force-dynamic'
/**
 * Extension Action Endpoint
 * 
 * Receives action results from extension
 * Stores proof bundles
 * Updates execution state
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '@/lib/executeos/engine'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { userId, sessionId, stepId, success, result, error, proof, requiresAssist, assistMessage } = body
    
    if (!userId || !sessionId || !stepId) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      )
    }
    
    const supabase = await createClient()
    
    // Verify session
    const { data: session, error: sessionError } = await supabase
      .from('extension_sessions')
      .select('*')
      .eq('user_id', userId)
      .eq('session_id', sessionId)
      .single()
    
    if (sessionError || !session) {
      return NextResponse.json(
        { error: 'Invalid session' },
        { status: 401 }
      )
    }
    
    // Get run/goal info from step
    const { data: step, error: stepError } = await supabase
      .from('plan_steps')
      .select('run_id, goal_id')
      .eq('id', stepId)
      .single()
    
    if (stepError || !step) {
      return NextResponse.json(
        { error: 'Step not found' },
        { status: 404 }
      )
    }
    
    // Store proof bundle
    if (proof) {
      const { error: proofError } = await supabase
        .from('proof_bundles')
        .insert({
          step_id: stepId,
          run_id: step.run_id,
          proof_type: 'local_operator',
          proof_data: proof,
          created_at: new Date().toISOString(),
        })
      
      if (proofError) {
        console.error('Failed to store proof bundle:', proofError)
      }
    }
    
    // Update step status
    const { error: updateError } = await supabase
      .from('plan_steps')
      .update({
        status: success ? 'completed' : 'failed',
        completed_at: success ? new Date().toISOString() : null,
        error_message: error || null,
        result_data: result || null,
      })
      .eq('id', stepId)
    
    if (updateError) {
      console.error('Failed to update step:', updateError)
    }
    
    // Emit event
    if (success) {
      await emitEvent(step.run_id, step.goal_id, {
        kind: 'plan_step_completed',
        message: `Local operator completed: ${stepId}`,
        data: {
          stepId,
          result,
          proof,
        },
      })
    } else {
      await emitEvent(step.run_id, step.goal_id, {
        kind: 'plan_step_failed',
        message: `Local operator failed: ${error}`,
        data: {
          stepId,
          error,
          requiresAssist,
          assistMessage,
        },
      })
    }
    
    return NextResponse.json({
      success: true,
      message: 'Action result received',
    })
  } catch (error: any) {
    console.error('Extension action endpoint failed:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}
