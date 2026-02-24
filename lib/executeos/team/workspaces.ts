/**
 * Team Workspaces
 * 
 * PHASE 23 — TEAM WORKSPACES + HANDOFFS
 * 
 * Team workspaces:
 * - Create and manage workspaces
 * - Shared responsibilities
 * - Team members and roles
 */

import { createClient } from '@/lib/supabase/server'

export interface Workspace {
  id: string
  name: string
  description?: string
  ownerId: string
  members: WorkspaceMember[]
  sharedResponsibilities: SharedResponsibility[]
  createdAt: string
  updatedAt: string
}

export interface WorkspaceMember {
  id: string
  workspaceId: string
  userId: string
  role: 'owner' | 'admin' | 'member' | 'viewer'
  joinedAt: string
  permissions?: string[]
}

export interface SharedResponsibility {
  id: string
  workspaceId: string
  title: string
  description?: string
  assignedTo: string[] // User IDs
  dueDate?: string
  status: 'pending' | 'in_progress' | 'completed'
  priority?: 'low' | 'medium' | 'high'
  createdAt: string
  updatedAt: string
}

/**
 * Create workspace
 */
export async function createWorkspace(
  name: string,
  ownerId: string,
  description?: string
): Promise<Workspace> {
  const supabase = await createClient()

  const workspaceId = `workspace_${Date.now()}_${Math.random().toString(36).substring(7)}`
  const now = new Date().toISOString()

  // Create workspace
  await supabase.from('workspaces').insert({
    id: workspaceId,
    name,
    description,
    owner_id: ownerId,
    created_at: now,
    updated_at: now,
  })

  // Add owner as member
  await supabase.from('workspace_members').insert({
    id: `member_${workspaceId}_${ownerId}`,
    workspace_id: workspaceId,
    user_id: ownerId,
    role: 'owner',
    joined_at: now,
  })

  const workspace: Workspace = {
    id: workspaceId,
    name,
    description,
    ownerId,
    members: [
      {
        id: `member_${workspaceId}_${ownerId}`,
        workspaceId,
        userId: ownerId,
        role: 'owner',
        joinedAt: now,
      },
    ],
    sharedResponsibilities: [],
    createdAt: now,
    updatedAt: now,
  }

  return workspace
}

/**
 * Get workspace
 */
export async function getWorkspace(workspaceId: string): Promise<Workspace | null> {
  const supabase = await createClient()

  try {
    const { data: workspace } = await supabase
      .from('workspaces')
      .select('*')
      .eq('id', workspaceId)
      .single()

    if (!workspace) {
      return null
    }

    // Get members
    const { data: members } = await supabase
      .from('workspace_members')
      .select('*')
      .eq('workspace_id', workspaceId)

    // Get shared responsibilities
    const { data: responsibilities } = await supabase
      .from('shared_responsibilities')
      .select('*')
      .eq('workspace_id', workspaceId)

    return {
      id: workspace.id,
      name: workspace.name,
      description: workspace.description,
      ownerId: workspace.owner_id,
      members: (members || []).map(m => ({
        id: m.id,
        workspaceId: m.workspace_id,
        userId: m.user_id,
        role: m.role,
        joinedAt: m.joined_at,
        permissions: m.permissions ? JSON.parse(m.permissions) : undefined,
      })),
      sharedResponsibilities: (responsibilities || []).map(r => ({
        id: r.id,
        workspaceId: r.workspace_id,
        title: r.title,
        description: r.description,
        assignedTo: r.assigned_to ? JSON.parse(r.assigned_to) : [],
        dueDate: r.due_date,
        status: r.status,
        priority: r.priority,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
      createdAt: workspace.created_at,
      updatedAt: workspace.updated_at,
    }
  } catch (error) {
    console.warn('Failed to get workspace:', error)
    return null
  }
}

/**
 * Add member to workspace
 */
export async function addWorkspaceMember(
  workspaceId: string,
  userId: string,
  role: WorkspaceMember['role'] = 'member',
  addedBy: string
): Promise<WorkspaceMember> {
  const supabase = await createClient()

  // Verify adder has permission
  const workspace = await getWorkspace(workspaceId)
  if (!workspace) {
    throw new Error('Workspace not found')
  }

  const adder = workspace.members.find(m => m.userId === addedBy)
  if (!adder || (adder.role !== 'owner' && adder.role !== 'admin')) {
    throw new Error('Insufficient permissions to add members')
  }

  const memberId = `member_${workspaceId}_${userId}`
  const member: WorkspaceMember = {
    id: memberId,
    workspaceId,
    userId,
    role,
    joinedAt: new Date().toISOString(),
  }

  await supabase.from('workspace_members').insert({
    id: member.id,
    workspace_id: workspaceId,
    user_id: userId,
    role: member.role,
    joined_at: member.joinedAt,
  })

  return member
}

/**
 * Create shared responsibility
 */
export async function createSharedResponsibility(
  workspaceId: string,
  title: string,
  assignedTo: string[],
  options?: {
    description?: string
    dueDate?: string
    priority?: 'low' | 'medium' | 'high'
  }
): Promise<SharedResponsibility> {
  const supabase = await createClient()

  const responsibilityId = `responsibility_${Date.now()}_${Math.random().toString(36).substring(7)}`
  const now = new Date().toISOString()

  const responsibility: SharedResponsibility = {
    id: responsibilityId,
    workspaceId,
    title,
    description: options?.description,
    assignedTo,
    dueDate: options?.dueDate,
    status: 'pending',
    priority: options?.priority || 'medium',
    createdAt: now,
    updatedAt: now,
  }

  await supabase.from('shared_responsibilities').insert({
    id: responsibility.id,
    workspace_id: workspaceId,
    title: responsibility.title,
    description: responsibility.description,
    assigned_to: JSON.stringify(responsibility.assignedTo),
    due_date: responsibility.dueDate,
    status: responsibility.status,
    priority: responsibility.priority,
    created_at: responsibility.createdAt,
    updated_at: responsibility.updatedAt,
  })

  return responsibility
}

/**
 * Get user workspaces
 */
export async function getUserWorkspaces(userId: string): Promise<Workspace[]> {
  const supabase = await createClient()

  try {
    // Get workspaces where user is a member
    const { data: memberships } = await supabase
      .from('workspace_members')
      .select('workspace_id')
      .eq('user_id', userId)

    if (!memberships || memberships.length === 0) {
      return []
    }

    const workspaceIds = memberships.map(m => m.workspace_id)

    const { data: workspaces } = await supabase
      .from('workspaces')
      .select('*')
      .in('id', workspaceIds)

    if (!workspaces) {
      return []
    }

    // Get full workspace details
    const fullWorkspaces = await Promise.all(
      workspaces.map(w => getWorkspace(w.id))
    )

    return fullWorkspaces.filter((w): w is Workspace => w !== null)
  } catch (error) {
    console.warn('Failed to get user workspaces:', error)
    return []
  }
}

/**
 * Check if user has role in workspace
 */
export async function getUserWorkspaceRole(
  workspaceId: string,
  userId: string
): Promise<WorkspaceMember['role'] | null> {
  const supabase = await createClient()

  try {
    const { data: member } = await supabase
      .from('workspace_members')
      .select('role')
      .eq('workspace_id', workspaceId)
      .eq('user_id', userId)
      .single()

    return member?.role || null
  } catch (error) {
    return null
  }
}
