/**
 * PHASE 1 & 5: Trigger One-Time Execution
 * 
 * Safe execution contract: only accepts intent
 */

import { NextRequest, NextResponse } from 'next/server'
import { authenticateAPIRequest, checkAPIRateLimit, logAPIRequest } from '@/lib/integrations/api-middleware'
import { createClient } from '@/lib/supabase/server'
import { createExternalReference } from '@/lib/integrations/external-references'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: NextRequest) {
  const startTime = Date.now()
  
  // Authenticate
  const auth = await authenticateAPIRequest(request)
  if (auth.response) {
    return auth.response
  }
  const { apiKey } = auth
  
  // Check rate limit
  const rateLimit = await checkAPIRateLimit(apiKey, '/api/v1/actions', true)
  if (rateLimit.response) {
    return rateLimit.response
  }
  
  try {
    const body = await request.json()
    const { intent, constraints, externalId, externalSystem } = body
    
    if (!intent || typeof intent !== 'string') {
      await logAPIRequest(apiKey.id, '/api/v1/actions', 'POST', 400, startTime)
      return NextResponse.json(
        { error: 'intent is required' },
        { status: 400 }
      )
    }
    
    const supabase = await createClient()
    
    // Create goal for one-time execution
    const { data: goal, error: goalError } = await supabase
      .from('goals')
      .insert({
        user_id: null,
        organization_id: apiKey.organizationId,
        intent_text: intent,
        type: 'CUSTOM_EXECUTION',
        status: 'pending',
        constraints_json: constraints || {},
        metadata: {
          source: 'external_system',
          api_key_id: apiKey.id,
          external_reference_id: externalId || null,
        },
      })
      .select()
      .single()
    
    if (goalError || !goal) {
      await logAPIRequest(apiKey.id, '/api/v1/actions', 'POST', 500, startTime)
      return NextResponse.json(
        { error: 'Failed to create action' },
        { status: 500 }
      )
    }
    
    // Create external reference if provided
    if (externalId && externalSystem) {
      await createExternalReference(
        apiKey.organizationId,
        externalSystem,
        externalId,
        undefined,
        goal.id
      )
    }
    
    // Trigger execution
    const { executeGoal } = await import('@/lib/executeos/engine')
    const runId = await executeGoal(
      (goal as { user_id?: string | null }).user_id ?? '',
      'CUSTOM_EXECUTION',
      {
        intentText: intent,
        constraints: constraints || {},
      }
    )
    
    await logAPIRequest(apiKey.id, '/api/v1/actions', 'POST', 200, startTime)
    
    return NextResponse.json({
      id: runId,
      goalId: goal.id,
      status: 'executing',
      intent,
    })
  } catch (error: any) {
    await logAPIRequest(apiKey.id, '/api/v1/actions', 'POST', 500, startTime)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}
