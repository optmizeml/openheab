/**
 * OPERATIONS INBOX LAYER - Triage Engine
 * 
 * PHASE 3: Decide who should handle an OperationItem
 */

import { createClient } from '@/lib/supabase/server'
import { makeDecision, type DecisionContext } from '@/lib/policy/decision-engine'
import type { OperationItem, OperationCategory } from './operation-item'

export type TriageDecision = 'system_auto' | 'system_with_approval' | 'human_operator' | 'human_owner'

export interface TriageResult {
  decision: TriageDecision
  reason: string
  confidence: number
  category?: OperationCategory
  priority?: 'low' | 'medium' | 'high' | 'critical'
}

/**
 * Triage an operation item to decide handler
 */
export async function triageOperationItem(
  item: OperationItem
): Promise<TriageResult> {
  const supabase = await createClient()

  // Infer category if unknown
  let category = item.category
  if (category === 'unknown') {
    category = inferCategory(item)
  }

  // Infer priority if not set
  const priority = item.priority || inferPriority(item)

  // Infer risk level and confidence
  const riskLevel = inferRiskLevel(item, category)
  const confidence = inferConfidence(item, category)

  // Check if guarantee exists for this category
  const { data: guarantee } = await supabase
    .from('guarantees')
    .select('*')
    .eq('organization_id', item.organizationId)
    .eq('type', mapCategoryToGuaranteeType(category))
    .in('status', ['active', 'watching'])
    .single()

  // Use Policy Brain decision engine
  const decisionContext: DecisionContext = {
    userId: item.assignedToUserId || '', // Use org owner if not assigned
    category: mapCategoryToPolicyCategory(category) as import('@/lib/policy/user-policy').PolicyCategory,
    domain: extractDomain(item),
    actionType: inferActionType(item, category),
    riskLevel,
    confidence,
    reversible: inferReversibility(category),
    isNewDomain: false, // Would check domain history
  }

  const policyDecision = await makeDecision(decisionContext)

  // Map policy decision to triage decision
  let triageDecision: TriageDecision
  let reason: string

  if (policyDecision.decision === 'auto_execute') {
    triageDecision = 'system_auto'
    reason = `Policy allows auto-execution: ${policyDecision.reason}`
  } else if (policyDecision.decision === 'ask_user') {
    if (riskLevel === 'high' || riskLevel === 'critical') {
      triageDecision = 'human_owner'
      reason = `High risk requires owner approval: ${policyDecision.reason}`
    } else {
      triageDecision = 'system_with_approval'
      reason = `Requires approval: ${policyDecision.reason}`
    }
  } else {
    triageDecision = 'human_owner'
    reason = `Policy blocks execution: ${policyDecision.reason}`
  }

  // Override with guarantee if exists and active
  if (guarantee && guarantee.status === 'active') {
    if (guarantee.confidence >= 0.8) {
      triageDecision = 'system_auto'
      reason = `Guarantee covers this: ${guarantee.description}`
    } else {
      triageDecision = 'system_with_approval'
      reason = `Guarantee covers this but requires approval: ${guarantee.description}`
    }
  }

  const confidenceNum = confidence === 'certain' ? 1 : confidence === 'very_likely' ? 0.9 : 0.5
  // Log triage decision
  await supabase
    .from('operation_item_triage_log')
    .insert({
      operation_item_id: item.id,
      decision: triageDecision,
      reason,
      confidence: confidenceNum,
    })

  return {
    decision: triageDecision,
    reason,
    confidence: confidenceNum,
    category,
    priority,
  }
}

/**
 * Auto-triage operation item and update status
 */
export async function autoTriageOperationItem(itemId: string): Promise<TriageResult> {
  const supabase = await createClient()

  // Get item
  const { data: item } = await supabase
    .from('operation_items')
    .select('*')
    .eq('id', itemId)
    .single()

  if (!item) {
    throw new Error('Operation item not found')
  }

  const mapped = mapToOperationItem(item)

  // Update status to triaging
  await supabase
    .from('operation_items')
    .update({ status: 'triaging' })
    .eq('id', itemId)

  // Triage
  const result = await triageOperationItem(mapped)

  // Update item based on triage result
  const updates: any = {
    category: result.category,
    priority: result.priority,
  }

  if (result.decision === 'system_auto' || result.decision === 'system_with_approval') {
    updates.handled_by = 'system'
    updates.status = result.decision === 'system_auto' ? 'executing' : 'waiting'
  } else {
    updates.handled_by = 'human'
    updates.status = 'assigned'
    // Assign based on decision
    if (result.decision === 'human_owner') {
      // Get org owner
      const { data: owner } = await supabase
        .from('organization_members')
        .select('user_id')
        .eq('organization_id', mapped.organizationId)
        .eq('role', 'owner')
        .limit(1)
        .single()

      if (owner) {
        updates.assigned_to_user_id = owner.user_id
      }
    } else {
      // Assign to operator
      const { data: operator } = await supabase
        .from('organization_members')
        .select('user_id')
        .eq('organization_id', mapped.organizationId)
        .eq('role', 'operator')
        .limit(1)
        .single()

      if (operator) {
        updates.assigned_to_user_id = operator.user_id
      }
    }
  }

  await supabase
    .from('operation_items')
    .update(updates)
    .eq('id', itemId)

  return result
}

// Helper functions

function inferCategory(item: OperationItem): OperationCategory {
  const summaryLower = item.summary.toLowerCase()
  const detailsStr = JSON.stringify(item.details).toLowerCase()

  if (summaryLower.includes('invoice') || summaryLower.includes('billing') || summaryLower.includes('payment')) {
    return 'billing'
  }
  if (summaryLower.includes('refund') || summaryLower.includes('return')) {
    return 'refund'
  }
  if (summaryLower.includes('access') || summaryLower.includes('permission') || summaryLower.includes('login')) {
    return 'access'
  }
  if (summaryLower.includes('vendor') || summaryLower.includes('supplier')) {
    return 'vendor'
  }
  if (summaryLower.includes('compliance') || summaryLower.includes('audit')) {
    return 'compliance'
  }
  if (summaryLower.includes('account') || summaryLower.includes('user')) {
    return 'account'
  }

  return 'unknown'
}

function inferPriority(item: OperationItem): 'low' | 'medium' | 'high' | 'critical' {
  if (item.dueAt) {
    const hoursUntilDue = (item.dueAt.getTime() - Date.now()) / (1000 * 60 * 60)
    if (hoursUntilDue < 1) return 'critical'
    if (hoursUntilDue < 24) return 'high'
  }

  const summaryLower = item.summary.toLowerCase()
  if (summaryLower.includes('urgent') || summaryLower.includes('critical')) {
    return 'critical'
  }
  if (summaryLower.includes('important') || summaryLower.includes('asap')) {
    return 'high'
  }

  return 'medium'
}

function inferRiskLevel(item: OperationItem, category: OperationCategory): 'low' | 'medium' | 'high' | 'critical' {
  if (category === 'billing' || category === 'refund') {
    // Check for amount in details
    const amount = item.details?.amount as number | undefined
    if (amount && amount > 1000) return 'high'
    if (amount && amount > 100) return 'medium'
  }

  if (category === 'compliance' || category === 'access') {
    return 'high'
  }

  return 'medium'
}

function inferConfidence(item: OperationItem, category: OperationCategory): 'certain' | 'very_likely' | 'needs_review' {
  if (item.source === 'executionos' || item.source === 'portal') {
    return 'certain'
  }
  if (item.source === 'email' && item.details?.structured) {
    return 'very_likely'
  }
  return 'needs_review'
}

function inferReversibility(category: OperationCategory): boolean {
  return ['billing', 'refund', 'access'].includes(category)
}

function inferActionType(item: OperationItem, category: OperationCategory): string {
  const map: Record<OperationCategory, string> = {
    billing: 'process_invoice',
    refund: 'process_refund',
    access: 'manage_access',
    vendor: 'manage_vendor',
    compliance: 'compliance_review',
    account: 'manage_account',
    unknown: 'handle_item',
  }
  return map[category]
}

function mapCategoryToPolicyCategory(category: OperationCategory): string {
  const map: Record<OperationCategory, string> = {
    billing: 'invoices',
    refund: 'refunds',
    access: 'accounts',
    vendor: 'subscriptions',
    compliance: 'communication',
    account: 'accounts',
    unknown: 'communication',
  }
  return map[category]
}

function mapCategoryToGuaranteeType(category: OperationCategory): string {
  const map: Record<OperationCategory, string> = {
    billing: 'invoice_collection',
    refund: 'refund_follow_up',
    access: 'account_security',
    vendor: 'subscription_protection',
    compliance: 'custom',
    account: 'account_security',
    unknown: 'custom',
  }
  return map[category]
}

function extractDomain(item: OperationItem): string {
  return item.details?.domain || item.details?.vendor || 'unknown'
}

function mapToOperationItem(row: any): OperationItem {
  return {
    id: row.id,
    organizationId: row.organization_id,
    source: row.source,
    category: row.category,
    summary: row.summary,
    details: row.details || {},
    status: row.status,
    assignedToUserId: row.assigned_to_user_id,
    handledBy: row.handled_by,
    relatedRunId: row.related_run_id,
    relatedGuaranteeId: row.related_guarantee_id,
    priority: row.priority,
    dueAt: row.due_at ? new Date(row.due_at) : undefined,
    resolvedAt: row.resolved_at ? new Date(row.resolved_at) : undefined,
    resolutionSummary: row.resolution_summary,
    resolutionProofId: row.resolution_proof_id,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}
