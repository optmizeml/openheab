/**
 * Approval Chains
 * 
 * PHASE 23 — TEAM WORKSPACES + HANDOFFS
 * 
 * Approval chains (manager/legal):
 * - Create approval chains
 * - Request approvals
 * - Track approval status
 * - Multi-level approvals
 */

import { createClient } from '@/lib/supabase/server'

export interface ApprovalChain {
  id: string
  workspaceId: string
  name: string
  description?: string
  levels: ApprovalLevel[]
  createdAt: string
  updatedAt: string
}

export interface ApprovalLevel {
  level: number
  approvers: string[] // User IDs
  requiredApprovals: number // How many approvals needed at this level
  role?: string // Optional role requirement
}

export interface ApprovalRequest {
  id: string
  workspaceId: string
  chainId: string
  requestorId: string
  itemType: 'task' | 'execution' | 'expense' | 'document' | 'other'
  itemId: string
  itemTitle: string
  itemDescription?: string
  status: 'pending' | 'approved' | 'rejected' | 'cancelled'
  currentLevel: number
  approvals: Approval[]
  rejections: Approval[]
  createdAt: string
  completedAt?: string
}

export interface Approval {
  id: string
  requestId: string
  level: number
  approverId: string
  status: 'pending' | 'approved' | 'rejected'
  comment?: string
  createdAt: string
  decidedAt?: string
}

/**
 * Create approval chain
 */
export async function createApprovalChain(
  workspaceId: string,
  name: string,
  levels: ApprovalLevel[],
  description?: string
): Promise<ApprovalChain> {
  const supabase = await createClient()

  const chainId = `chain_${Date.now()}_${Math.random().toString(36).substring(7)}`
  const now = new Date().toISOString()

  const chain: ApprovalChain = {
    id: chainId,
    workspaceId,
    name,
    description,
    levels,
    createdAt: now,
    updatedAt: now,
  }

  await supabase.from('approval_chains').insert({
    id: chain.id,
    workspace_id: workspaceId,
    name: chain.name,
    description: chain.description,
    levels: JSON.stringify(chain.levels),
    created_at: chain.createdAt,
    updated_at: chain.updatedAt,
  })

  return chain
}

/**
 * Request approval
 */
export async function requestApproval(
  workspaceId: string,
  chainId: string,
  requestorId: string,
  itemType: ApprovalRequest['itemType'],
  itemId: string,
  itemTitle: string,
  options?: {
    itemDescription?: string
  }
): Promise<ApprovalRequest> {
  const supabase = await createClient()

  // Get approval chain
  const { data: chain } = await supabase
    .from('approval_chains')
    .select('*')
    .eq('id', chainId)
    .eq('workspace_id', workspaceId)
    .single()

  if (!chain) {
    throw new Error('Approval chain not found')
  }

  const levels = JSON.parse(chain.levels) as ApprovalLevel[]
  if (levels.length === 0) {
    throw new Error('Approval chain has no levels')
  }

  const requestId = `approval_${Date.now()}_${Math.random().toString(36).substring(7)}`
  const now = new Date().toISOString()

  const request: ApprovalRequest = {
    id: requestId,
    workspaceId,
    chainId,
    requestorId,
    itemType,
    itemId,
    itemTitle,
    itemDescription: options?.itemDescription,
    status: 'pending',
    currentLevel: 0,
    approvals: [],
    rejections: [],
    createdAt: now,
  }

  // Create approval request
  await supabase.from('approval_requests').insert({
    id: request.id,
    workspace_id: workspaceId,
    chain_id: chainId,
    requestor_id: requestorId,
    item_type: itemType,
    item_id: itemId,
    item_title: itemTitle,
    item_description: request.itemDescription,
    status: request.status,
    current_level: request.currentLevel,
    created_at: request.createdAt,
  })

  // Create initial approvals for first level
  const firstLevel = levels[0]
  for (const approverId of firstLevel.approvers) {
    await createApproval(requestId, 0, approverId)
  }

  return request
}

/**
 * Approve request
 */
export async function approveRequest(
  requestId: string,
  approverId: string,
  comment?: string
): Promise<ApprovalRequest> {
  const supabase = await createClient()

  // Get request
  const { data: request } = await supabase
    .from('approval_requests')
    .select('*')
    .eq('id', requestId)
    .single()

  if (!request) {
    throw new Error('Approval request not found')
  }

  // Verify status
  if (request.status !== 'pending') {
    throw new Error(`Request is already ${request.status}`)
  }

  // Get approval chain
  const { data: chain } = await supabase
    .from('approval_chains')
    .select('*')
    .eq('id', request.chain_id)
    .single()

  if (!chain) {
    throw new Error('Approval chain not found')
  }

  const levels = JSON.parse(chain.levels) as ApprovalLevel[]
  const currentLevel = levels[request.current_level]

  // Find approval for this approver at current level
  const { data: approval } = await supabase
    .from('approvals')
    .select('*')
    .eq('request_id', requestId)
    .eq('level', request.current_level)
    .eq('approver_id', approverId)
    .eq('status', 'pending')
    .single()

  if (!approval) {
    throw new Error('Approval not found or already decided')
  }

  // Update approval
  await supabase
    .from('approvals')
    .update({
      status: 'approved',
      comment,
      decided_at: new Date().toISOString(),
    })
    .eq('id', approval.id)

  // Check if level is complete
  const { data: levelApprovals } = await supabase
    .from('approvals')
    .select('*')
    .eq('request_id', requestId)
    .eq('level', request.current_level)
    .eq('status', 'approved')

  const approvedCount = levelApprovals?.length || 0

  if (approvedCount >= currentLevel.requiredApprovals) {
    // Level complete, move to next level or complete
    if (request.current_level < levels.length - 1) {
      // Move to next level
      const nextLevel = levels[request.current_level + 1]
      await supabase
        .from('approval_requests')
        .update({
          current_level: request.current_level + 1,
        })
        .eq('id', requestId)

      // Create approvals for next level
      for (const approverId of nextLevel.approvers) {
        await createApproval(requestId, request.current_level + 1, approverId)
      }
    } else {
      // All levels complete, approve request
      await supabase
        .from('approval_requests')
        .update({
          status: 'approved',
          completed_at: new Date().toISOString(),
        })
        .eq('id', requestId)
    }
  }

  // Get updated request
  const { data: updatedRequest } = await supabase
    .from('approval_requests')
    .select('*')
    .eq('id', requestId)
    .single()

  if (!updatedRequest) {
    throw new Error('Failed to get updated request')
  }

  // Get approvals
  const { data: approvals } = await supabase
    .from('approvals')
    .select('*')
    .eq('request_id', requestId)

  const approvalsList = (approvals || []).map(a => ({
    id: a.id,
    requestId: a.request_id,
    level: a.level,
    approverId: a.approver_id,
    status: a.status,
    comment: a.comment,
    createdAt: a.created_at,
    decidedAt: a.decided_at,
  }))

  return {
    id: updatedRequest.id,
    workspaceId: updatedRequest.workspace_id,
    chainId: updatedRequest.chain_id,
    requestorId: updatedRequest.requestor_id,
    itemType: updatedRequest.item_type,
    itemId: updatedRequest.item_id,
    itemTitle: updatedRequest.item_title,
    itemDescription: updatedRequest.item_description,
    status: updatedRequest.status,
    currentLevel: updatedRequest.current_level,
    approvals: approvalsList.filter(a => a.status === 'approved'),
    rejections: approvalsList.filter(a => a.status === 'rejected'),
    createdAt: updatedRequest.created_at,
    completedAt: updatedRequest.completed_at,
  }
}

/**
 * Reject request
 */
export async function rejectRequest(
  requestId: string,
  approverId: string,
  comment?: string
): Promise<ApprovalRequest> {
  const supabase = await createClient()

  // Get request
  const { data: request } = await supabase
    .from('approval_requests')
    .select('*')
    .eq('id', requestId)
    .single()

  if (!request) {
    throw new Error('Approval request not found')
  }

  // Verify status
  if (request.status !== 'pending') {
    throw new Error(`Request is already ${request.status}`)
  }

  // Find approval for this approver at current level
  const { data: approval } = await supabase
    .from('approvals')
    .select('*')
    .eq('request_id', requestId)
    .eq('level', request.current_level)
    .eq('approver_id', approverId)
    .eq('status', 'pending')
    .single()

  if (!approval) {
    throw new Error('Approval not found or already decided')
  }

  // Update approval
  await supabase
    .from('approvals')
    .update({
      status: 'rejected',
      comment,
      decided_at: new Date().toISOString(),
    })
    .eq('id', approval.id)

  // Reject entire request (any rejection at any level rejects the whole request)
  await supabase
    .from('approval_requests')
    .update({
      status: 'rejected',
      completed_at: new Date().toISOString(),
    })
    .eq('id', requestId)

  // Get updated request
  const { data: updatedRequest } = await supabase
    .from('approval_requests')
    .select('*')
    .eq('id', requestId)
    .single()

  if (!updatedRequest) {
    throw new Error('Failed to get updated request')
  }

  // Get approvals
  const { data: approvals } = await supabase
    .from('approvals')
    .select('*')
    .eq('request_id', requestId)

  const approvalsList = (approvals || []).map(a => ({
    id: a.id,
    requestId: a.request_id,
    level: a.level,
    approverId: a.approver_id,
    status: a.status,
    comment: a.comment,
    createdAt: a.created_at,
    decidedAt: a.decided_at,
  }))

  return {
    id: updatedRequest.id,
    workspaceId: updatedRequest.workspace_id,
    chainId: updatedRequest.chain_id,
    requestorId: updatedRequest.requestor_id,
    itemType: updatedRequest.item_type,
    itemId: updatedRequest.item_id,
    itemTitle: updatedRequest.item_title,
    itemDescription: updatedRequest.item_description,
    status: updatedRequest.status,
    currentLevel: updatedRequest.current_level,
    approvals: approvalsList.filter(a => a.status === 'approved'),
    rejections: approvalsList.filter(a => a.status === 'rejected'),
    createdAt: updatedRequest.created_at,
    completedAt: updatedRequest.completed_at,
  }
}

/**
 * Get approval requests for user
 */
export async function getUserApprovalRequests(
  userId: string,
  workspaceId?: string
): Promise<ApprovalRequest[]> {
  const supabase = await createClient()

  try {
    // Get requests where user is requestor or approver
    let query = supabase
      .from('approval_requests')
      .select('*')
      .or(`requestor_id.eq.${userId}`)
      .order('created_at', { ascending: false })

    if (workspaceId) {
      query = query.eq('workspace_id', workspaceId)
    }

    const { data: requests } = await query

    if (!requests) {
      return []
    }

    // Filter to requests where user is approver
    const approverRequests: ApprovalRequest[] = []
    for (const request of requests) {
      const { data: approvals } = await supabase
        .from('approvals')
        .select('*')
        .eq('request_id', request.id)
        .eq('approver_id', userId)
        .eq('status', 'pending')

      if (approvals && approvals.length > 0) {
        // Get full request details
        const { data: fullRequest } = await supabase
          .from('approval_requests')
          .select('*')
          .eq('id', request.id)
          .single()

        if (fullRequest) {
          const { data: allApprovals } = await supabase
            .from('approvals')
            .select('*')
            .eq('request_id', request.id)

          const approvalsList = (allApprovals || []).map(a => ({
            id: a.id,
            requestId: a.request_id,
            level: a.level,
            approverId: a.approver_id,
            status: a.status,
            comment: a.comment,
            createdAt: a.created_at,
            decidedAt: a.decided_at,
          }))

          approverRequests.push({
            id: fullRequest.id,
            workspaceId: fullRequest.workspace_id,
            chainId: fullRequest.chain_id,
            requestorId: fullRequest.requestor_id,
            itemType: fullRequest.item_type,
            itemId: fullRequest.item_id,
            itemTitle: fullRequest.item_title,
            itemDescription: fullRequest.item_description,
            status: fullRequest.status,
            currentLevel: fullRequest.current_level,
            approvals: approvalsList.filter(a => a.status === 'approved'),
            rejections: approvalsList.filter(a => a.status === 'rejected'),
            createdAt: fullRequest.created_at,
            completedAt: fullRequest.completed_at,
          })
        }
      }
    }

    // Combine requestor and approver requests
    const allRequests = [
      ...requests.map(r => ({
        id: r.id,
        workspaceId: r.workspace_id,
        chainId: r.chain_id,
        requestorId: r.requestor_id,
        itemType: r.item_type,
        itemId: r.item_id,
        itemTitle: r.item_title,
        itemDescription: r.item_description,
        status: r.status,
        currentLevel: r.current_level,
        approvals: [] as Approval[],
        rejections: [] as Approval[],
        createdAt: r.created_at,
        completedAt: r.completed_at,
      })),
      ...approverRequests,
    ]

    // Remove duplicates
    const uniqueRequests = Array.from(
      new Map(allRequests.map(r => [r.id, r])).values()
    )

    return uniqueRequests
  } catch (error) {
    console.warn('Failed to get approval requests:', error)
    return []
  }
}

/**
 * Create approval (helper)
 */
async function createApproval(
  requestId: string,
  level: number,
  approverId: string
): Promise<Approval> {
  const supabase = await createClient()

  const approvalId = `approval_${Date.now()}_${Math.random().toString(36).substring(7)}`
  const approval: Approval = {
    id: approvalId,
    requestId,
    level,
    approverId,
    status: 'pending',
    createdAt: new Date().toISOString(),
  }

  await supabase.from('approvals').insert({
    id: approval.id,
    request_id: requestId,
    level: approval.level,
    approver_id: approverId,
    status: approval.status,
    created_at: approval.createdAt,
  })

  return approval
}
