/**
 * PHASE 7: Enterprise + Teams
 * 
 * Workspaces, roles, shared responsibilities, approval chains, audit logs
 */

import { createClient } from '@/lib/supabase/server'

export type WorkspaceRole = 'owner' | 'admin' | 'member' | 'viewer'
export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'expired'

export interface Workspace {
  id: string
  name: string
  slug: string
  ownerId: string
  planTier: 'FREE' | 'PRO' | 'ELITE' | 'ENTERPRISE'
  createdAt: string
  updatedAt: string
}

export interface WorkspaceMember {
  id: string
  workspaceId: string
  userId: string
  role: WorkspaceRole
  invitedBy?: string
  joinedAt: string
}

export interface ApprovalChain {
  id: string
  workspaceId?: string
  responsibilityId?: string
  approverUserId: string
  status: ApprovalStatus
  requiredFor: 'execution' | 'high_risk_action' | 'budget_exceed' | 'custom'
  createdAt: string
  approvedAt?: string
  expiresAt?: string
  notes?: string
}

/**
 * Create workspace
 */
export async function createWorkspace(
  ownerId: string,
  name: string,
  slug: string
): Promise<Workspace> {
  const supabase = await createClient()
  
  const { data, error } = await supabase
    .from('workspaces')
    .insert({
      name,
      slug,
      owner_id: ownerId,
      plan_tier: 'FREE',
    })
    .select()
    .single()
  
  if (error) {
    throw new Error(`Failed to create workspace: ${error.message}`)
  }
  
  // Add owner as workspace member
  await supabase
    .from('workspace_members')
    .insert({
      workspace_id: data.id,
      user_id: ownerId,
      role: 'owner',
    })
  
  return {
    id: data.id,
    name: data.name,
    slug: data.slug,
    ownerId: data.owner_id,
    planTier: data.plan_tier,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
  }
}

/**
 * Add member to workspace
 */
export async function addWorkspaceMember(
  workspaceId: string,
  userId: string,
  role: WorkspaceRole,
  invitedBy: string
): Promise<WorkspaceMember> {
  const supabase = await createClient()
  
  const { data, error } = await supabase
    .from('workspace_members')
    .upsert({
      workspace_id: workspaceId,
      user_id: userId,
      role,
      invited_by: invitedBy,
    }, {
      onConflict: 'workspace_id,user_id',
    })
    .select()
    .single()
  
  if (error) {
    throw new Error(`Failed to add workspace member: ${error.message}`)
  }
  
  return {
    id: data.id,
    workspaceId: data.workspace_id,
    userId: data.user_id,
    role: data.role,
    invitedBy: data.invited_by,
    joinedAt: data.joined_at,
  }
}

/**
 * Create approval chain
 */
export async function createApprovalChain(
  approverUserId: string,
  options: {
    workspaceId?: string
    responsibilityId?: string
    requiredFor: ApprovalChain['requiredFor']
    expiresAt?: string
  }
): Promise<ApprovalChain> {
  const supabase = await createClient()
  
  const { data, error } = await supabase
    .from('approval_chains')
    .insert({
      workspace_id: options.workspaceId,
      responsibility_id: options.responsibilityId,
      approver_user_id: approverUserId,
      status: 'pending',
      required_for: options.requiredFor,
      expires_at: options.expiresAt,
    })
    .select()
    .single()
  
  if (error) {
    throw new Error(`Failed to create approval chain: ${error.message}`)
  }
  
  return {
    id: data.id,
    workspaceId: data.workspace_id,
    responsibilityId: data.responsibility_id,
    approverUserId: data.approver_user_id,
    status: data.status,
    requiredFor: data.required_for,
    createdAt: data.created_at,
    approvedAt: data.approved_at,
    expiresAt: data.expires_at,
    notes: data.notes,
  }
}

/**
 * Approve or reject approval chain
 */
export async function updateApprovalChain(
  approvalId: string,
  approverUserId: string,
  status: 'approved' | 'rejected',
  notes?: string
): Promise<ApprovalChain> {
  const supabase = await createClient()
  
  const { data, error } = await supabase
    .from('approval_chains')
    .update({
      status,
      approved_at: status === 'approved' ? new Date().toISOString() : null,
      notes,
    })
    .eq('id', approvalId)
    .eq('approver_user_id', approverUserId)
    .select()
    .single()
  
  if (error) {
    throw new Error(`Failed to update approval chain: ${error.message}`)
  }
  
  return {
    id: data.id,
    workspaceId: data.workspace_id,
    responsibilityId: data.responsibility_id,
    approverUserId: data.approver_user_id,
    status: data.status,
    requiredFor: data.required_for,
    createdAt: data.created_at,
    approvedAt: data.approved_at,
    expiresAt: data.expires_at,
    notes: data.notes,
  }
}

/**
 * Record audit log
 */
export async function recordAuditLog(
  userId: string,
  action: string,
  options: {
    workspaceId?: string
    resourceType?: string
    resourceId?: string
    metadata?: Record<string, any>
    ipAddress?: string
    userAgent?: string
  }
): Promise<void> {
  const supabase = await createClient()
  
  await supabase
    .from('audit_logs')
    .insert({
      workspace_id: options.workspaceId,
      user_id: userId,
      action,
      resource_type: options.resourceType,
      resource_id: options.resourceId,
      metadata: options.metadata || {},
      ip_address: options.ipAddress,
      user_agent: options.userAgent,
    })
}

/**
 * Get audit logs for workspace
 */
export async function getAuditLogs(
  workspaceId: string,
  options?: {
    limit?: number
    offset?: number
    action?: string
  }
): Promise<Array<{
  id: string
  action: string
  resourceType?: string
  resourceId?: string
  userId: string
  metadata: Record<string, any>
  createdAt: string
}>> {
  const supabase = await createClient()
  
  let query = supabase
    .from('audit_logs')
    .select('*')
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: false })
  
  if (options?.action) {
    query = query.eq('action', options.action)
  }
  
  if (options?.limit) {
    query = query.limit(options.limit)
  }
  
  if (options?.offset) {
    query = query.range(options.offset, options.offset + (options.limit || 50) - 1)
  }
  
  const { data, error } = await query
  
  if (error) {
    throw new Error(`Failed to get audit logs: ${error.message}`)
  }
  
  return (data || []).map(log => ({
    id: log.id,
    action: log.action,
    resourceType: log.resource_type,
    resourceId: log.resource_id,
    userId: log.user_id,
    metadata: log.metadata || {},
    createdAt: log.created_at,
  }))
}
