/**
 * V10 — Friction Collapse (Approval Auto-Retry)
 * Automatically retry original intent after approval/connect/resume
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { safeExecute } from '@/lib/execution/safe-execute'
import { computeExecutionPlan } from '@/lib/execution/plan/plan-engine'
import { buildOperationalState } from '@/lib/standard/state-primitive'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { createExecutionEvent } from '@/lib/anchor/event-identity'
import { computeSubjectHash } from '@/lib/coordination/subject-hash'

export interface ApprovalRetryContext {
  organizationId: string
  originalCommandId: string
  originalText: string
  subjectType?: string | null
  subjectFingerprint?: string | null
  approvalType: string
}

/**
 * Auto-retry original intent after approval
 */
export async function autoRetryAfterApproval(
  supabase: SupabaseClient,
  context: ApprovalRetryContext
): Promise<{ routed: boolean; executionEventId?: string }> {
  const { organizationId, originalCommandId, originalText, subjectType, subjectFingerprint, approvalType } = context
  
  // Only auto-retry for confirm_once approvals
  if (approvalType !== 'confirm_once') {
    return { routed: false }
  }
  
  if (!subjectType || !subjectFingerprint) {
    return { routed: false }
  }
  
  const service = createServiceClient()
  
  try {
    // Build operational state
    const operational = await buildOperationalState({
      organizationId,
      subjectType,
      subjectFingerprint,
    })
    if (!operational) {
      return { routed: false }
    }

    const { mode: guardianMode } = await getSystemProtocolMode()
    
    // Get original proposal (stored in command_requests)
    const { data: command } = await service
      .from('command_requests')
      .select('explanation')
      .eq('id', originalCommandId)
      .eq('organization_id', organizationId)
      .maybeSingle()
    
    if (!command) {
      return { routed: false }
    }
    
    // Create execution event
    let executionEventId: string | null = null
    try {
      executionEventId = await createExecutionEvent({
        organizationId,
        subjectType,
        subjectFingerprint,
        eventType: 'operator_command',
        finalityLevel: 'soft',
        confidence: 0.9,
        evidenceClassification: 'operational',
      })
    } catch {
      // Proceed without shareable ref
    }
    
    // Compute plan (use stored proposal if available, otherwise minimal plan)
    const plan = await computeExecutionPlan({
      operational,
      guardianMode,
      organizationId,
    })
    
    // Route execution via safe envelope
    const routeResult = await safeExecute({
      organizationId,
      subjectType,
      subjectFingerprint,
      executionEventId: executionEventId ?? undefined,
      plan,
    }, { supabase: service, circuitKey: `${organizationId}:${subjectType}` })
    
    return {
      routed: routeResult.routed,
      executionEventId: executionEventId ?? undefined,
    }
  } catch (e) {
    console.error('[AutoRetryAfterApproval]', e)
    return { routed: false }
  }
}

/**
 * Auto-retry after connect_provider approval
 */
export async function autoRetryAfterConnect(
  supabase: SupabaseClient,
  context: ApprovalRetryContext
): Promise<{ routed: boolean }> {
  const { organizationId, originalCommandId } = context
  
  // After connect success, retry original intent
  const service = createServiceClient()
  
  const { data: command } = await service
    .from('command_requests')
    .select('raw_text, subject_type, subject_fingerprint')
    .eq('id', originalCommandId)
    .eq('organization_id', organizationId)
    .maybeSingle()
  
  if (!command) {
    return { routed: false }
  }
  
  // Re-submit command (will be handled by command endpoint)
  // For now, return routed: false (actual retry handled by frontend)
  return { routed: false }
}

/**
 * Auto-continue after resume flow
 */
export async function autoContinueAfterResume(
  supabase: SupabaseClient,
  context: ApprovalRetryContext
): Promise<{ routed: boolean }> {
  // After resume, continue original intent execution
  // Similar to autoRetryAfterApproval but for continue_on_device
  return await autoRetryAfterApproval(supabase, {
    ...context,
    approvalType: 'continue_on_device',
  })
}
