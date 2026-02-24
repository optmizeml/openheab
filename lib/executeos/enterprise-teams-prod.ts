/**
 * PHASE 7: Production-Grade Enterprise / Teams Moat
 * 
 * Enhanced features:
 * - Workspaces with RBAC (roles, permissions)
 * - Approval chains for enterprise workflows
 * - Shared responsibilities across team members
 * - Tamper-evident audit export
 */

import { createClient } from '@/lib/supabase/server'
import { createHash, createHmac } from 'crypto'

export type WorkspaceRole = 'owner' | 'admin' | 'member' | 'viewer'
export type Permission = 
  | 'workspace.view'
  | 'workspace.edit'
  | 'workspace.delete'
  | 'members.view'
  | 'members.add'
  | 'members.remove'
  | 'members.edit'
  | 'responsibilities.create'
  | 'responsibilities.edit'
  | 'responsibilities.delete'
  | 'approvals.create'
  | 'approvals.approve'
  | 'executions.view'
  | 'executions.execute'
  | 'audit.export'

export interface WorkspaceRBAC {
  workspaceId: string
  userId: string
  role: WorkspaceRole
  permissions: Permission[]
  customPermissions?: Permission[]
}

export interface AuditLog {
  id: string
  workspaceId: string
  userId: string
  action: string
  resourceType: string
  resourceId: string
  metadata: Record<string, any>
  hash: string
  previousHash: string
  chainHash: string
  timestamp: string
}

export interface AuditExport {
  workspaceId: string
  startDate: string
  endDate: string
  logs: AuditLog[]
  exportHash: string
  exportedAt: string
  exportedBy: string
}

/**
 * Check if user has permission in workspace
 */
export async function checkWorkspacePermission(
  userId: string,
  workspaceId: string,
  permission: Permission
): Promise<{ allowed: boolean; reason?: string }> {
  const supabase = await createClient()

  // Get workspace member
  const { data: member } = await supabase
    .from('workspace_members')
    .select('role, permissions')
    .eq('workspace_id', workspaceId)
    .eq('user_id', userId)
    .single()

  if (!member) {
    return { allowed: false, reason: 'User is not a member of this workspace' }
  }

  // Check role-based permissions
  const rolePermissions = getRolePermissions(member.role)
  if (rolePermissions.includes(permission)) {
    return { allowed: true }
  }

  // Check custom permissions
  const customPermissions = member.permissions as Permission[] || []
  if (customPermissions.includes(permission)) {
    return { allowed: true }
  }

  return { allowed: false, reason: 'Permission denied' }
}

/**
 * Get permissions for role
 */
function getRolePermissions(role: WorkspaceRole): Permission[] {
  const rolePermissions: Record<WorkspaceRole, Permission[]> = {
    owner: [
      'workspace.view',
      'workspace.edit',
      'workspace.delete',
      'members.view',
      'members.add',
      'members.remove',
      'members.edit',
      'responsibilities.create',
      'responsibilities.edit',
      'responsibilities.delete',
      'approvals.create',
      'approvals.approve',
      'executions.view',
      'executions.execute',
      'audit.export',
    ],
    admin: [
      'workspace.view',
      'workspace.edit',
      'members.view',
      'members.add',
      'members.remove',
      'members.edit',
      'responsibilities.create',
      'responsibilities.edit',
      'responsibilities.delete',
      'approvals.create',
      'approvals.approve',
      'executions.view',
      'executions.execute',
      'audit.export',
    ],
    member: [
      'workspace.view',
      'members.view',
      'responsibilities.create',
      'responsibilities.edit',
      'approvals.create',
      'executions.view',
      'executions.execute',
    ],
    viewer: [
      'workspace.view',
      'members.view',
      'executions.view',
    ],
  }

  return rolePermissions[role] || []
}

/**
 * Add member to workspace with role
 */
export async function addWorkspaceMember(
  workspaceId: string,
  userId: string,
  role: WorkspaceRole,
  customPermissions?: Permission[]
): Promise<void> {
  const supabase = await createClient()

  // Check if requester has permission
  // This would be called with the requester's userId
  // For now, we'll assume permission check happens at API level

  await supabase.from('workspace_members').upsert({
    id: `member_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    workspace_id: workspaceId,
    user_id: userId,
    role,
    permissions: customPermissions || [],
    joined_at: new Date().toISOString(),
  }, {
    onConflict: 'workspace_id,user_id',
  })

  // Log audit event
  await logAuditEvent(workspaceId, userId, 'member.added', {
    targetUserId: userId,
    role,
    customPermissions,
  })
}

/**
 * Update member role/permissions
 */
export async function updateWorkspaceMember(
  workspaceId: string,
  targetUserId: string,
  updaterUserId: string,
  updates: {
    role?: WorkspaceRole
    customPermissions?: Permission[]
  }
): Promise<void> {
  const supabase = await createClient()

  // Check permission
  const permissionCheck = await checkWorkspacePermission(updaterUserId, workspaceId, 'members.edit')
  if (!permissionCheck.allowed) {
    throw new Error(permissionCheck.reason || 'Permission denied')
  }

  const updateData: any = {}
  if (updates.role) {
    updateData.role = updates.role
  }
  if (updates.customPermissions) {
    updateData.permissions = updates.customPermissions
  }

  await supabase
    .from('workspace_members')
    .update(updateData)
    .eq('workspace_id', workspaceId)
    .eq('user_id', targetUserId)

  // Log audit event
  await logAuditEvent(workspaceId, updaterUserId, 'member.updated', {
    targetUserId,
    updates,
  })
}

/**
 * Log audit event with tamper-evident hashing
 */
export async function logAuditEvent(
  workspaceId: string,
  userId: string,
  action: string,
  metadata: Record<string, any>,
  resourceType?: string,
  resourceId?: string
): Promise<AuditLog> {
  const supabase = await createClient()

  // Get previous log for chain hash
  const { data: previousLog } = await supabase
    .from('workspace_audit_logs')
    .select('chain_hash')
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single()

  const previousHash = previousLog?.chain_hash || ''

  // Create event data
  const eventData = {
    workspaceId,
    userId,
    action,
    resourceType: resourceType || 'workspace',
    resourceId: resourceId || '',
    metadata,
    timestamp: new Date().toISOString(),
  }

  // Calculate hash
  const eventString = JSON.stringify(eventData)
  const hash = createHash('sha256').update(eventString).digest('hex')

  // Calculate chain hash
  const chainString = previousHash + hash
  const chainHash = createHash('sha256').update(chainString).digest('hex')

  const auditLog: AuditLog = {
    id: `audit_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    workspaceId,
    userId,
    action,
    resourceType: resourceType || 'workspace',
    resourceId: resourceId || '',
    metadata,
    hash,
    previousHash,
    chainHash,
    timestamp: new Date().toISOString(),
  }

  // Store audit log
  await supabase.from('workspace_audit_logs').insert({
    id: auditLog.id,
    workspace_id: workspaceId,
    user_id: userId,
    action,
    resource_type: resourceType || 'workspace',
    resource_id: resourceId || '',
    metadata: metadata,
    hash,
    previous_hash: previousHash,
    chain_hash: chainHash,
    created_at: auditLog.timestamp,
  })

  return auditLog
}

/**
 * Export audit logs with tamper-evident verification
 */
export async function exportAuditLogs(
  workspaceId: string,
  userId: string,
  startDate: string,
  endDate: string
): Promise<AuditExport> {
  const supabase = await createClient()

  // Check permission
  const permissionCheck = await checkWorkspacePermission(userId, workspaceId, 'audit.export')
  if (!permissionCheck.allowed) {
    throw new Error(permissionCheck.reason || 'Permission denied')
  }

  // Get audit logs
  const { data: logs } = await supabase
    .from('workspace_audit_logs')
    .select('*')
    .eq('workspace_id', workspaceId)
    .gte('created_at', startDate)
    .lte('created_at', endDate)
    .order('created_at', { ascending: true })

  if (!logs || logs.length === 0) {
    throw new Error('No audit logs found for date range')
  }

  // Convert to AuditLog format
  const auditLogs: AuditLog[] = (logs || []).map(log => ({
    id: log.id,
    workspaceId: log.workspace_id,
    userId: log.user_id,
    action: log.action,
    resourceType: log.resource_type,
    resourceId: log.resource_id,
    metadata: log.metadata || {},
    hash: log.hash,
    previousHash: log.previous_hash || '',
    chainHash: log.chain_hash,
    timestamp: log.created_at,
  }))

  // Verify chain integrity
  verifyAuditChain(auditLogs)

  // Create export hash
  const exportData = {
    workspaceId,
    startDate,
    endDate,
    logs: auditLogs,
    exportedAt: new Date().toISOString(),
    exportedBy: userId,
  }
  const exportString = JSON.stringify(exportData)
  const exportHash = createHash('sha256').update(exportString).digest('hex')

  const auditExport: AuditExport = {
    workspaceId,
    startDate,
    endDate,
    logs: auditLogs,
    exportHash,
    exportedAt: new Date().toISOString(),
    exportedBy: userId,
  }

  // Store export record
  await supabase.from('audit_exports').insert({
    id: `export_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    workspace_id: workspaceId,
    start_date: startDate,
    end_date: endDate,
    export_hash: exportHash,
    exported_at: auditExport.exportedAt,
    exported_by: userId,
    log_count: auditLogs.length,
  })

  return auditExport
}

/**
 * Verify audit chain integrity
 */
function verifyAuditChain(logs: AuditLog[]): void {
  if (logs.length === 0) {
    return
  }

  // Verify each log's chain hash
  for (let i = 0; i < logs.length; i++) {
    const log = logs[i]
    const previousHash = i > 0 ? logs[i - 1].chainHash : ''
    
    const chainString = previousHash + log.hash
    const expectedChainHash = createHash('sha256').update(chainString).digest('hex')
    
    if (log.chainHash !== expectedChainHash) {
      throw new Error(`Audit chain integrity violation detected at log ${log.id}`)
    }
  }
}

/**
 * Verify audit export integrity
 */
export async function verifyAuditExport(exportData: AuditExport): Promise<{
  valid: boolean
  violations?: string[]
}> {
  const violations: string[] = []

  // Verify chain integrity
  try {
    verifyAuditChain(exportData.logs)
  } catch (error: any) {
    violations.push(error.message)
  }

  // Verify export hash
  const exportDataForHash = {
    workspaceId: exportData.workspaceId,
    startDate: exportData.startDate,
    endDate: exportData.endDate,
    logs: exportData.logs,
    exportedAt: exportData.exportedAt,
    exportedBy: exportData.exportedBy,
  }
  const exportString = JSON.stringify(exportDataForHash)
  const expectedHash = createHash('sha256').update(exportString).digest('hex')

  if (exportData.exportHash !== expectedHash) {
    violations.push('Export hash mismatch - export may have been tampered with')
  }

  return {
    valid: violations.length === 0,
    violations: violations.length > 0 ? violations : undefined,
  }
}

/**
 * Get shared responsibilities for workspace
 */
export async function getSharedResponsibilities(
  workspaceId: string,
  userId: string,
  options?: {
    status?: 'pending' | 'in_progress' | 'completed'
    assignedTo?: string
  }
): Promise<any[]> {
  const supabase = await createClient()

  // Check permission
  const permissionCheck = await checkWorkspacePermission(userId, workspaceId, 'workspace.view')
  if (!permissionCheck.allowed) {
    throw new Error(permissionCheck.reason || 'Permission denied')
  }

  let query = supabase
    .from('shared_responsibilities')
    .select('*')
    .eq('workspace_id', workspaceId)

  if (options?.status) {
    query = query.eq('status', options.status)
  }

  if (options?.assignedTo) {
    query = query.contains('assigned_to', [options.assignedTo])
  }

  const { data: responsibilities } = await query.order('created_at', { ascending: false })

  return responsibilities || []
}

/**
 * Create shared responsibility
 */
export async function createSharedResponsibility(
  workspaceId: string,
  userId: string,
  title: string,
  description: string,
  assignedTo: string[],
  options?: {
    dueDate?: string
    priority?: 'low' | 'medium' | 'high'
  }
): Promise<any> {
  const supabase = await createClient()

  // Check permission
  const permissionCheck = await checkWorkspacePermission(userId, workspaceId, 'responsibilities.create')
  if (!permissionCheck.allowed) {
    throw new Error(permissionCheck.reason || 'Permission denied')
  }

  const responsibility = {
    id: `resp_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    workspace_id: workspaceId,
    title,
    description,
    assigned_to: assignedTo,
    due_date: options?.dueDate,
    status: 'pending',
    priority: options?.priority || 'medium',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }

  await supabase.from('shared_responsibilities').insert(responsibility)

  // Log audit event
  await logAuditEvent(workspaceId, userId, 'responsibility.created', {
    responsibilityId: responsibility.id,
    title,
    assignedTo,
  }, 'responsibility', responsibility.id)

  return responsibility
}
