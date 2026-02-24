/**
 * OPERATIONS INBOX LAYER - OperationItem Model
 * 
 * PHASE 1: Core OperationItem entity
 */

import { createClient } from '@/lib/supabase/server'

export type OperationSource = 'email' | 'webhook' | 'api' | 'executionos' | 'portal' | 'manual'
export type OperationCategory = 'billing' | 'refund' | 'access' | 'vendor' | 'compliance' | 'account' | 'unknown'
export type OperationStatus = 'new' | 'triaging' | 'assigned' | 'executing' | 'waiting' | 'resolved'
export type OperationPriority = 'low' | 'medium' | 'high' | 'critical'
export type HandlerType = 'system' | 'human'

export interface OperationItem {
  id: string
  organizationId: string
  source: OperationSource
  category: OperationCategory
  summary: string
  details: Record<string, any>
  status: OperationStatus
  assignedToUserId?: string
  handledBy: HandlerType
  relatedRunId?: string
  relatedGuaranteeId?: string
  priority: OperationPriority
  dueAt?: Date
  resolvedAt?: Date
  resolutionSummary?: string
  resolutionProofId?: string
  createdAt: Date
  updatedAt: Date
}

/**
 * Create a new OperationItem
 */
export async function createOperationItem(
  organizationId: string,
  item: {
    source: OperationSource
    category?: OperationCategory
    summary: string
    details?: Record<string, any>
    priority?: OperationPriority
    dueAt?: Date
    handledBy?: HandlerType
  }
): Promise<OperationItem> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('operation_items')
    .insert({
      organization_id: organizationId,
      source: item.source,
      category: item.category || 'unknown',
      summary: item.summary,
      details: item.details || {},
      priority: item.priority || 'medium',
      due_at: item.dueAt?.toISOString(),
      handled_by: item.handledBy || 'human',
      status: 'new',
    })
    .select()
    .single()

  if (error) {
    throw new Error(`Failed to create operation item: ${error.message}`)
  }

  const operationItem = mapToOperationItem(data)

  // COLLECTIVE INTELLIGENCE: Contribute anonymized signal
  try {
    const { contributeSignal, createVendorFingerprint } = await import('@/lib/collective/global-signal')
    
    // Extract domain from details if available
    const domain = item.details?.domain || item.details?.vendor_domain
    
    if (domain) {
      await contributeSignal({
        signalType: 'historical_operation_item',
        category: operationItem.category === 'unknown' ? 'billing' : operationItem.category as any,
        domain,
        impactLevel: operationItem.priority === 'critical' ? 'critical' :
                    operationItem.priority === 'high' ? 'high' :
                    operationItem.priority === 'medium' ? 'medium' : 'low',
        confidence: 0.7,
      })
    }
  } catch (error) {
    // Don't fail operation item creation if signal contribution fails
    console.warn('Failed to contribute signal for operation item:', error)
  }

  return operationItem
}

/**
 * Get operation items for an organization
 */
export async function getOperationItems(
  organizationId: string,
  filters?: {
    status?: OperationStatus
    category?: OperationCategory
    assignedToUserId?: string
    handledBy?: HandlerType
    priority?: OperationPriority
  }
): Promise<OperationItem[]> {
  const supabase = await createClient()

  let query = supabase
    .from('operation_items')
    .select('*')
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false })

  if (filters?.status) {
    query = query.eq('status', filters.status)
  }
  if (filters?.category) {
    query = query.eq('category', filters.category)
  }
  if (filters?.assignedToUserId) {
    query = query.eq('assigned_to_user_id', filters.assignedToUserId)
  }
  if (filters?.handledBy) {
    query = query.eq('handled_by', filters.handledBy)
  }
  if (filters?.priority) {
    query = query.eq('priority', filters.priority)
  }

  const { data, error } = await query

  if (error) {
    throw new Error(`Failed to get operation items: ${error.message}`)
  }

  return (data || []).map(mapToOperationItem)
}

/**
 * Update operation item status
 */
export async function updateOperationItemStatus(
  itemId: string,
  status: OperationStatus,
  updates?: {
    assignedToUserId?: string
    handledBy?: HandlerType
    relatedRunId?: string
    resolutionSummary?: string
    resolutionProofId?: string
  }
): Promise<void> {
  const supabase = await createClient()

  const updateData: any = {
    status,
  }

  if (status === 'resolved') {
    updateData.resolved_at = new Date().toISOString()
  }

  if (updates?.assignedToUserId !== undefined) {
    updateData.assigned_to_user_id = updates.assignedToUserId
  }
  if (updates?.handledBy) {
    updateData.handled_by = updates.handledBy
  }
  if (updates?.relatedRunId) {
    updateData.related_run_id = updates.relatedRunId
  }
  if (updates?.resolutionSummary) {
    updateData.resolution_summary = updates.resolutionSummary
  }
  if (updates?.resolutionProofId) {
    updateData.resolution_proof_id = updates.resolutionProofId
  }

  const { error } = await supabase
    .from('operation_items')
    .update(updateData)
    .eq('id', itemId)

  if (error) {
    throw new Error(`Failed to update operation item: ${error.message}`)
  }
}

/**
 * Assign operation item to a user
 */
export async function assignOperationItem(
  itemId: string,
  userId: string,
  assignedByUserId: string
): Promise<void> {
  const supabase = await createClient()

  // Update item
  await updateOperationItemStatus(itemId, 'assigned', { assignedToUserId: userId })

  // Log assignment
  await supabase
    .from('operation_item_assignments')
    .insert({
      operation_item_id: itemId,
      assigned_to_user_id: userId,
      assigned_by_user_id: assignedByUserId,
    })
}

// Helper functions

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
