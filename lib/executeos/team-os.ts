/**
 * Team OS
 * 
 * PHASE 11 — TEAM OS (ENTERPRISE MOAT)
 * 
 * Implement:
 * - Shared responsibilities
 * - Approvals chains
 * - Org memory (SOPs, playbooks)
 * - Audit exports & proof bundles
 */

import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'

export interface Team {
  id: string
  name: string
  organizationId: string
  createdAt: string
  updatedAt: string
}

export interface TeamMember {
  id: string
  teamId: string
  userId: string
  role: 'owner' | 'admin' | 'member' | 'viewer'
  permissions: string[]
  joinedAt: string
}

export interface SharedResponsibility {
  id: string
  teamId: string
  assignedTo: string // userId
  title: string
  description: string
  status: 'pending' | 'in_progress' | 'completed' | 'blocked'
  priority: 'low' | 'medium' | 'high' | 'urgent'
  dueDate?: string
  createdAt: string
  completedAt?: string
}

export interface ApprovalChain {
  id: string
  teamId: string
  name: string
  steps: ApprovalStep[]
  enabled: boolean
  createdAt: string
}

export interface ApprovalStep {
  order: number
  approverRole: string // e.g., 'admin', 'owner'
  approverUserId?: string // Optional specific user
  required: boolean
  timeout?: number // hours
}

export interface ApprovalRequest {
  id: string
  approvalChainId: string
  runId: string
  requestedBy: string // userId
  currentStep: number
  status: 'pending' | 'approved' | 'rejected' | 'expired'
  steps: ApprovalStepStatus[]
  createdAt: string
  completedAt?: string
}

export interface ApprovalStepStatus {
  stepOrder: number
  status: 'pending' | 'approved' | 'rejected' | 'skipped' | 'expired'
  approvedBy?: string
  approvedAt?: string
  notes?: string
}

export interface OrgMemory {
  id: string
  organizationId: string
  type: 'sop' | 'playbook' | 'template' | 'knowledge'
  title: string
  content: string
  tags: string[]
  createdBy: string
  createdAt: string
  updatedAt: string
  usageCount: number
}

export interface AuditLog {
  id: string
  organizationId: string
  teamId?: string
  userId: string
  action: string
  resourceType: string
  resourceId: string
  details: Record<string, any>
  timestamp: string
}

/**
 * Create or get team
 */
export async function getOrCreateTeam(
  organizationId: string,
  name: string
): Promise<Team> {
  const supabase = await createClient()

  try {
    // Check if team exists
    const { data: existing } = await supabase
      .from('teams')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('name', name)
      .single()

    if (existing) {
      return {
        id: existing.id,
        name: existing.name,
        organizationId: existing.organization_id,
        createdAt: existing.created_at,
        updatedAt: existing.updated_at,
      }
    }

    // Create new team
    const team: Team = {
      id: `team_${Date.now()}_${Math.random().toString(36).substring(7)}`,
      name,
      organizationId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }

    await supabase.from('teams').insert({
      id: team.id,
      organization_id: organizationId,
      name,
      created_at: team.createdAt,
      updated_at: team.updatedAt,
    })

    return team
  } catch (error) {
    console.warn('Failed to get or create team:', error)
    throw error
  }
}

/**
 * Add team member
 */
export async function addTeamMember(
  teamId: string,
  userId: string,
  role: 'owner' | 'admin' | 'member' | 'viewer',
  permissions: string[] = []
): Promise<TeamMember> {
  const supabase = await createClient()

  const member: TeamMember = {
    id: `member_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    teamId,
    userId,
    role,
    permissions,
    joinedAt: new Date().toISOString(),
  }

  try {
    await supabase.from('team_members').insert({
      id: member.id,
      team_id: teamId,
      user_id: userId,
      role,
      permissions,
      joined_at: member.joinedAt,
    })

    // Log audit
    await logAudit({
      organizationId: '', // Would need to get from team
      userId,
      action: 'team_member_added',
      resourceType: 'team_member',
      resourceId: member.id,
      details: { teamId, role, permissions },
    })

    return member
  } catch (error) {
    console.warn('Failed to add team member:', error)
    throw error
  }
}

/**
 * Create shared responsibility
 */
export async function createSharedResponsibility(
  teamId: string,
  assignedTo: string,
  title: string,
  description: string,
  priority: 'low' | 'medium' | 'high' | 'urgent' = 'medium',
  dueDate?: string
): Promise<SharedResponsibility> {
  const supabase = await createClient()

  const responsibility: SharedResponsibility = {
    id: `resp_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    teamId,
    assignedTo,
    title,
    description,
    status: 'pending',
    priority,
    dueDate,
    createdAt: new Date().toISOString(),
  }

  try {
    await supabase.from('shared_responsibilities').insert({
      id: responsibility.id,
      team_id: teamId,
      assigned_to: assignedTo,
      title,
      description,
      status: responsibility.status,
      priority,
      due_date: dueDate,
      created_at: responsibility.createdAt,
    })

    return responsibility
  } catch (error) {
    console.warn('Failed to create shared responsibility:', error)
    throw error
  }
}

/**
 * Create approval chain
 */
export async function createApprovalChain(
  teamId: string,
  name: string,
  steps: ApprovalStep[]
): Promise<ApprovalChain> {
  const supabase = await createClient()

  const chain: ApprovalChain = {
    id: `chain_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    teamId,
    name,
    steps,
    enabled: true,
    createdAt: new Date().toISOString(),
  }

  try {
    await supabase.from('approval_chains').insert({
      id: chain.id,
      team_id: teamId,
      name,
      steps: JSON.stringify(steps),
      enabled: true,
      created_at: chain.createdAt,
    })

    return chain
  } catch (error) {
    console.warn('Failed to create approval chain:', error)
    throw error
  }
}

/**
 * Request approval
 */
export async function requestApproval(
  approvalChainId: string,
  runId: string,
  requestedBy: string
): Promise<ApprovalRequest> {
  const supabase = await createClient()

  // Get approval chain
  const { data: chain } = await supabase
    .from('approval_chains')
    .select('*')
    .eq('id', approvalChainId)
    .single()

  if (!chain) {
    throw new Error('Approval chain not found')
  }

  const steps = JSON.parse(chain.steps || '[]') as ApprovalStep[]

  const request: ApprovalRequest = {
    id: `approval_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    approvalChainId,
    runId,
    requestedBy,
    currentStep: 0,
    status: 'pending',
    steps: steps.map((step, index) => ({
      stepOrder: index,
      status: index === 0 ? 'pending' : 'pending',
    })),
    createdAt: new Date().toISOString(),
  }

  try {
    await supabase.from('approval_requests').insert({
      id: request.id,
      approval_chain_id: approvalChainId,
      run_id: runId,
      requested_by: requestedBy,
      current_step: request.currentStep,
      status: request.status,
      steps: JSON.stringify(request.steps),
      created_at: request.createdAt,
    })

    return request
  } catch (error) {
    console.warn('Failed to request approval:', error)
    throw error
  }
}

/**
 * Approve or reject approval request
 */
export async function processApproval(
  approvalRequestId: string,
  userId: string,
  approved: boolean,
  notes?: string
): Promise<ApprovalRequest> {
  const supabase = await createClient()

  // Get approval request
  const { data: request } = await supabase
    .from('approval_requests')
    .select('*')
    .eq('id', approvalRequestId)
    .single()

  if (!request) {
    throw new Error('Approval request not found')
  }

  const steps = JSON.parse(request.steps || '[]') as ApprovalStepStatus[]
  const currentStep = steps[request.current_step]

  if (!currentStep || currentStep.status !== 'pending') {
    throw new Error('Current step is not pending')
  }

  // Update current step
  currentStep.status = approved ? 'approved' : 'rejected'
  currentStep.approvedBy = userId
  currentStep.approvedAt = new Date().toISOString()
  if (notes) {
    currentStep.notes = notes
  }

  // Determine next status
  let newStatus: 'pending' | 'approved' | 'rejected' | 'expired' = request.status
  let nextStep = request.current_step

  if (!approved) {
    newStatus = 'rejected'
  } else {
    // Check if there are more steps
    const nextStepIndex = request.current_step + 1
    if (nextStepIndex < steps.length) {
      nextStep = nextStepIndex
      steps[nextStep].status = 'pending'
    } else {
      newStatus = 'approved'
    }
  }

  const updatedRequest: ApprovalRequest = {
    id: request.id,
    approvalChainId: request.approval_chain_id,
    runId: request.run_id,
    requestedBy: request.requested_by,
    currentStep: nextStep,
    status: newStatus,
    steps,
    createdAt: request.created_at,
    completedAt: newStatus !== 'pending' ? new Date().toISOString() : undefined,
  }

  try {
    await supabase
      .from('approval_requests')
      .update({
        current_step: updatedRequest.currentStep,
        status: updatedRequest.status,
        steps: JSON.stringify(updatedRequest.steps),
        completed_at: updatedRequest.completedAt,
      })
      .eq('id', approvalRequestId)

    // Log audit
    await logAudit({
      organizationId: '', // Would need to get from team
      userId,
      action: approved ? 'approval_approved' : 'approval_rejected',
      resourceType: 'approval_request',
      resourceId: approvalRequestId,
      details: { approved, notes, step: request.current_step },
    })

    return updatedRequest
  } catch (error) {
    console.warn('Failed to process approval:', error)
    throw error
  }
}

/**
 * Store org memory (SOP, playbook, template, knowledge)
 */
export async function storeOrgMemory(
  organizationId: string,
  type: 'sop' | 'playbook' | 'template' | 'knowledge',
  title: string,
  content: string,
  createdBy: string,
  tags: string[] = []
): Promise<OrgMemory> {
  const supabase = await createClient()

  const memory: OrgMemory = {
    id: `memory_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    organizationId,
    type,
    title,
    content,
    tags,
    createdBy,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    usageCount: 0,
  }

  try {
    await supabase.from('org_memory').insert({
      id: memory.id,
      organization_id: organizationId,
      type,
      title,
      content,
      tags,
      created_by: createdBy,
      created_at: memory.createdAt,
      updated_at: memory.updatedAt,
      usage_count: 0,
    })

    return memory
  } catch (error) {
    console.warn('Failed to store org memory:', error)
    throw error
  }
}

/**
 * Retrieve org memory
 */
export async function retrieveOrgMemory(
  organizationId: string,
  query: string,
  type?: 'sop' | 'playbook' | 'template' | 'knowledge',
  limit: number = 5
): Promise<OrgMemory[]> {
  const supabase = await createClient()

  try {
    let queryBuilder = supabase
      .from('org_memory')
      .select('*')
      .eq('organization_id', organizationId)
      .order('usage_count', { ascending: false })
      .limit(limit)

    if (type) {
      queryBuilder = queryBuilder.eq('type', type)
    }

    // Simple text search (would use full-text search in production)
    const { data } = await queryBuilder

    if (!data) {
      return []
    }

    // Filter by query (simple contains check)
    const memories = data
      .filter(m => 
        m.title.toLowerCase().includes(query.toLowerCase()) ||
        m.content.toLowerCase().includes(query.toLowerCase()) ||
        m.tags.some((tag: string) => tag.toLowerCase().includes(query.toLowerCase()))
      )
      .map(m => ({
        id: m.id,
        organizationId: m.organization_id,
        type: m.type,
        title: m.title,
        content: m.content,
        tags: m.tags || [],
        createdBy: m.created_by,
        createdAt: m.created_at,
        updatedAt: m.updated_at,
        usageCount: m.usage_count || 0,
      }))

    // Increment usage count
    for (const memory of memories) {
      await supabase
        .from('org_memory')
        .update({ usage_count: memory.usageCount + 1 })
        .eq('id', memory.id)
    }

    return memories
  } catch (error) {
    console.warn('Failed to retrieve org memory:', error)
    return []
  }
}

/**
 * Log audit event
 */
export async function logAudit(
  audit: Omit<AuditLog, 'id' | 'timestamp'>
): Promise<AuditLog> {
  const supabase = await createClient()

  const auditLog: AuditLog = {
    id: `audit_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    organizationId: audit.organizationId,
    teamId: audit.teamId,
    userId: audit.userId,
    action: audit.action,
    resourceType: audit.resourceType,
    resourceId: audit.resourceId,
    details: audit.details,
    timestamp: new Date().toISOString(),
  }

  try {
    await supabase.from('audit_logs').insert({
      id: auditLog.id,
      organization_id: auditLog.organizationId,
      team_id: auditLog.teamId,
      user_id: auditLog.userId,
      action: auditLog.action,
      resource_type: auditLog.resourceType,
      resource_id: auditLog.resourceId,
      details: JSON.stringify(auditLog.details),
      timestamp: auditLog.timestamp,
    })

    return auditLog
  } catch (error) {
    console.warn('Failed to log audit:', error)
    throw error
  }
}

/**
 * Export audit logs
 */
export async function exportAuditLogs(
  organizationId: string,
  startDate?: string,
  endDate?: string,
  teamId?: string
): Promise<AuditLog[]> {
  const supabase = await createClient()

  try {
    let query = supabase
      .from('audit_logs')
      .select('*')
      .eq('organization_id', organizationId)
      .order('timestamp', { ascending: false })

    if (startDate) {
      query = query.gte('timestamp', startDate)
    }

    if (endDate) {
      query = query.lte('timestamp', endDate)
    }

    if (teamId) {
      query = query.eq('team_id', teamId)
    }

    const { data } = await query

    if (!data) {
      return []
    }

    return data.map(log => ({
      id: log.id,
      organizationId: log.organization_id,
      teamId: log.team_id,
      userId: log.user_id,
      action: log.action,
      resourceType: log.resource_type,
      resourceId: log.resource_id,
      details: typeof log.details === 'string' ? JSON.parse(log.details) : log.details,
      timestamp: log.timestamp,
    }))
  } catch (error) {
    console.warn('Failed to export audit logs:', error)
    return []
  }
}

/**
 * Check if approval is required for action
 */
export async function isApprovalRequired(
  teamId: string,
  actionType: string,
  riskLevel: 'low' | 'medium' | 'high'
): Promise<{
  required: boolean
  approvalChainId?: string
}> {
  const supabase = await createClient()

  try {
    // Get approval chains for team
    const { data: chains } = await supabase
      .from('approval_chains')
      .select('*')
      .eq('team_id', teamId)
      .eq('enabled', true)

    if (!chains || chains.length === 0) {
      return { required: false }
    }

    // Check if any chain applies to this action/risk level
    // For now, simple check: high risk always requires approval
    if (riskLevel === 'high') {
      const firstChain = chains[0]
      return {
        required: true,
        approvalChainId: firstChain.id,
      }
    }

    return { required: false }
  } catch (error) {
    console.warn('Failed to check approval requirement:', error)
    return { required: false }
  }
}
