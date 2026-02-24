/**
 * PHASE 1 & 5: Create Responsibility via API
 * 
 * Safe execution contract: only accepts intent, outcomeType, optional constraints
 * ExecutionOS decides method internally
 */

import { NextRequest, NextResponse } from 'next/server'
import { authenticateAPIRequest, checkAPIRateLimit, logAPIRequest } from '@/lib/integrations/api-middleware'
import { createClient } from '@/lib/supabase/server'
import { createExternalReference } from '@/lib/integrations/external-references'
import { deliverWebhook } from '@/lib/integrations/webhooks'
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
  const rateLimit = await checkAPIRateLimit(apiKey, '/api/v1/responsibilities', true)
  if (rateLimit.response) {
    return rateLimit.response
  }
  
  try {
    const body = await request.json()
    const { intent, outcomeType, constraints, externalId, externalSystem } = body
    
    if (!intent || typeof intent !== 'string') {
      await logAPIRequest(apiKey.id, '/api/v1/responsibilities', 'POST', 400, startTime)
      return NextResponse.json(
        { error: 'intent is required' },
        { status: 400 }
      )
    }
    
    const supabase = await createClient()
    
    // PHASE 5: Safe execution contract - only accept intent, not raw actions
    // Create goal with intent (ExecutionOS will decide method)
    const { data: goal, error: goalError } = await supabase
      .from('goals')
      .insert({
        user_id: null, // API-created goals don't have a user
        organization_id: apiKey.organizationId,
        intent_text: intent,
        type: outcomeType || 'CUSTOM_EXECUTION',
        status: 'pending',
        constraints_json: constraints || {},
      })
      .select()
      .single()
    
    if (goalError || !goal) {
      await logAPIRequest(apiKey.id, '/api/v1/responsibilities', 'POST', 500, startTime)
      return NextResponse.json(
        { error: 'Failed to create responsibility' },
        { status: 500 }
      )
    }
    
    // Create responsibility
    const { data: responsibility, error: respError } = await supabase
      .from('responsibilities')
      .insert({
        user_id: null,
        organization_id: apiKey.organizationId,
        goal_id: goal.id,
        outcome: intent,
        domain: 'business', // Default, can be inferred from intent
        state: 'pre_validation',
      })
      .select()
      .single()
    
    if (respError || !responsibility) {
      await logAPIRequest(apiKey.id, '/api/v1/responsibilities', 'POST', 500, startTime)
      return NextResponse.json(
        { error: 'Failed to create responsibility' },
        { status: 500 }
      )
    }
    
    // PHASE 3: Create external reference if provided
    if (externalId && externalSystem) {
      await createExternalReference(
        apiKey.organizationId,
        externalSystem,
        externalId,
        responsibility.id,
        goal.id
      )
    }
    
    // PHASE 7: Mark as API-triggered
    await supabase
      .from('goals')
      .update({
        metadata: {
          source: 'external_system',
          api_key_id: apiKey.id,
          external_reference_id: externalId || null,
        },
      })
      .eq('id', goal.id)
    
    // Trigger execution
    const { executeGoal } = await import('@/lib/executeos/engine')
    const runId = await executeGoal(
      (goal as { user_id?: string | null }).user_id ?? '',
      outcomeType || 'CUSTOM_EXECUTION',
      {
        intentText: intent,
        constraints: constraints || {},
      }
    )
    
    await logAPIRequest(apiKey.id, '/api/v1/responsibilities', 'POST', 200, startTime)
    
    return NextResponse.json({
      id: responsibility.id,
      goalId: goal.id,
      runId,
      status: 'pending',
      intent,
    })
  } catch (error: any) {
    await logAPIRequest(apiKey.id, '/api/v1/responsibilities', 'POST', 500, startTime)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}
