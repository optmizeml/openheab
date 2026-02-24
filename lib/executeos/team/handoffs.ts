/**
 * Task Handoffs
 * 
 * PHASE 23 — TEAM WORKSPACES + HANDOFFS
 * 
 * Handoff tasks to teammates:
 * - Create handoff requests
 * - Accept/reject handoffs
 * - Track handoff status
 * - Generate handoff events
 */

import { createClient } from '@/lib/supabase/server'

export interface Handoff {
  id: string
  workspaceId: string
  fromUserId: string
  toUserId: string
  taskId: string
  taskTitle: string
  taskDescription?: string
  context?: string
  priority?: 'low' | 'medium' | 'high'
  status: 'pending' | 'accepted' | 'rejected' | 'completed'
  createdAt: string
  acceptedAt?: string
  rejectedAt?: string
  completedAt?: string
  rejectionReason?: string
}

export interface HandoffEvent {
  id: string
  handoffId: string
  type: 'created' | 'accepted' | 'rejected' | 'completed' | 'updated'
  userId: string
  message?: string
  metadata?: Record<string, any>
  createdAt: string
}

/**
 * Create handoff request
 */
export async function createHandoff(
  workspaceId: string,
  fromUserId: string,
  toUserId: string,
  taskId: string,
  taskTitle: string,
  options?: {
    taskDescription?: string
    context?: string
    priority?: 'low' | 'medium' | 'high'
  }
): Promise<Handoff> {
  const supabase = await createClient()

  // Verify both users are workspace members
  const fromRole = await getUserWorkspaceRole(workspaceId, fromUserId)
  const toRole = await getUserWorkspaceRole(workspaceId, toUserId)

  if (!fromRole || !toRole) {
    throw new Error('Both users must be workspace members')
  }

  const handoffId = `handoff_${Date.now()}_${Math.random().toString(36).substring(7)}`
  const now = new Date().toISOString()

  const handoff: Handoff = {
    id: handoffId,
    workspaceId,
    fromUserId,
    toUserId,
    taskId,
    taskTitle,
    taskDescription: options?.taskDescription,
    context: options?.context,
    priority: options?.priority || 'medium',
    status: 'pending',
    createdAt: now,
  }

  // Create handoff
  await supabase.from('handoffs').insert({
    id: handoff.id,
    workspace_id: workspaceId,
    from_user_id: fromUserId,
    to_user_id: toUserId,
    task_id: taskId,
    task_title: taskTitle,
    task_description: handoff.taskDescription,
    context: handoff.context,
    priority: handoff.priority,
    status: handoff.status,
    created_at: handoff.createdAt,
  })

  // Create handoff event
  await createHandoffEvent(handoffId, fromUserId, 'created', {
    message: `Handed off "${taskTitle}" to teammate`,
  })

  return handoff
}

/**
 * Accept handoff
 */
export async function acceptHandoff(
  handoffId: string,
  userId: string
): Promise<Handoff> {
  const supabase = await createClient()

  // Get handoff
  const { data: handoff } = await supabase
    .from('handoffs')
    .select('*')
    .eq('id', handoffId)
    .single()

  if (!handoff) {
    throw new Error('Handoff not found')
  }

  // Verify user is the recipient
  if (handoff.to_user_id !== userId) {
    throw new Error('Only the recipient can accept this handoff')
  }

  // Verify status is pending
  if (handoff.status !== 'pending') {
    throw new Error(`Handoff is already ${handoff.status}`)
  }

  const acceptedAt = new Date().toISOString()

  // Update handoff
  await supabase
    .from('handoffs')
    .update({
      status: 'accepted',
      accepted_at: acceptedAt,
    })
    .eq('id', handoffId)

  // Create handoff event
  await createHandoffEvent(handoffId, userId, 'accepted', {
    message: `Accepted handoff "${handoff.task_title}"`,
  })

  return {
    id: handoff.id,
    workspaceId: handoff.workspace_id,
    fromUserId: handoff.from_user_id,
    toUserId: handoff.to_user_id,
    taskId: handoff.task_id,
    taskTitle: handoff.task_title,
    taskDescription: handoff.task_description,
    context: handoff.context,
    priority: handoff.priority,
    status: 'accepted',
    createdAt: handoff.created_at,
    acceptedAt,
  }
}

/**
 * Reject handoff
 */
export async function rejectHandoff(
  handoffId: string,
  userId: string,
  reason?: string
): Promise<Handoff> {
  const supabase = await createClient()

  // Get handoff
  const { data: handoff } = await supabase
    .from('handoffs')
    .select('*')
    .eq('id', handoffId)
    .single()

  if (!handoff) {
    throw new Error('Handoff not found')
  }

  // Verify user is the recipient
  if (handoff.to_user_id !== userId) {
    throw new Error('Only the recipient can reject this handoff')
  }

  // Verify status is pending
  if (handoff.status !== 'pending') {
    throw new Error(`Handoff is already ${handoff.status}`)
  }

  const rejectedAt = new Date().toISOString()

  // Update handoff
  await supabase
    .from('handoffs')
    .update({
      status: 'rejected',
      rejected_at: rejectedAt,
      rejection_reason: reason,
    })
    .eq('id', handoffId)

  // Create handoff event
  await createHandoffEvent(handoffId, userId, 'rejected', {
    message: `Rejected handoff "${handoff.task_title}"`,
    metadata: { reason }, // Store reason in metadata since reason property doesn't exist
  })

  return {
    id: handoff.id,
    workspaceId: handoff.workspace_id,
    fromUserId: handoff.from_user_id,
    toUserId: handoff.to_user_id,
    taskId: handoff.task_id,
    taskTitle: handoff.task_title,
    taskDescription: handoff.task_description,
    context: handoff.context,
    priority: handoff.priority,
    status: 'rejected',
    createdAt: handoff.created_at,
    rejectedAt,
    rejectionReason: reason,
  }
}

/**
 * Complete handoff
 */
export async function completeHandoff(
  handoffId: string,
  userId: string
): Promise<Handoff> {
  const supabase = await createClient()

  // Get handoff
  const { data: handoff } = await supabase
    .from('handoffs')
    .select('*')
    .eq('id', handoffId)
    .single()

  if (!handoff) {
    throw new Error('Handoff not found')
  }

  // Verify user is the recipient
  if (handoff.to_user_id !== userId) {
    throw new Error('Only the recipient can complete this handoff')
  }

  // Verify status is accepted
  if (handoff.status !== 'accepted') {
    throw new Error(`Handoff must be accepted before completion (current: ${handoff.status})`)
  }

  const completedAt = new Date().toISOString()

  // Update handoff
  await supabase
    .from('handoffs')
    .update({
      status: 'completed',
      completed_at: completedAt,
    })
    .eq('id', handoffId)

  // Create handoff event
  await createHandoffEvent(handoffId, userId, 'completed', {
    message: `Completed handoff "${handoff.task_title}"`,
  })

  return {
    id: handoff.id,
    workspaceId: handoff.workspace_id,
    fromUserId: handoff.from_user_id,
    toUserId: handoff.to_user_id,
    taskId: handoff.task_id,
    taskTitle: handoff.task_title,
    taskDescription: handoff.task_description,
    context: handoff.context,
    priority: handoff.priority,
    status: 'completed',
    createdAt: handoff.created_at,
    acceptedAt: handoff.accepted_at,
    completedAt,
  }
}

/**
 * Get handoffs for user
 */
export async function getUserHandoffs(
  userId: string,
  workspaceId?: string
): Promise<Handoff[]> {
  const supabase = await createClient()

  try {
    let query = supabase
      .from('handoffs')
      .select('*')
      .or(`from_user_id.eq.${userId},to_user_id.eq.${userId}`)
      .order('created_at', { ascending: false })

    if (workspaceId) {
      query = query.eq('workspace_id', workspaceId)
    }

    const { data: handoffs } = await query

    if (!handoffs) {
      return []
    }

    return handoffs.map(h => ({
      id: h.id,
      workspaceId: h.workspace_id,
      fromUserId: h.from_user_id,
      toUserId: h.to_user_id,
      taskId: h.task_id,
      taskTitle: h.task_title,
      taskDescription: h.task_description,
      context: h.context,
      priority: h.priority,
      status: h.status,
      createdAt: h.created_at,
      acceptedAt: h.accepted_at,
      rejectedAt: h.rejected_at,
      completedAt: h.completed_at,
      rejectionReason: h.rejection_reason,
    }))
  } catch (error) {
    console.warn('Failed to get handoffs:', error)
    return []
  }
}

/**
 * Get handoff events
 */
export async function getHandoffEvents(handoffId: string): Promise<HandoffEvent[]> {
  const supabase = await createClient()

  try {
    const { data: events } = await supabase
      .from('handoff_events')
      .select('*')
      .eq('handoff_id', handoffId)
      .order('created_at', { ascending: true })

    if (!events) {
      return []
    }

    return events.map(e => ({
      id: e.id,
      handoffId: e.handoff_id,
      type: e.type,
      userId: e.user_id,
      message: e.message,
      metadata: e.metadata ? JSON.parse(e.metadata) : undefined,
      createdAt: e.created_at,
    }))
  } catch (error) {
    console.warn('Failed to get handoff events:', error)
    return []
  }
}

/**
 * Create handoff event
 */
async function createHandoffEvent(
  handoffId: string,
  userId: string,
  type: HandoffEvent['type'],
  options?: {
    message?: string
    metadata?: Record<string, any>
  }
): Promise<HandoffEvent> {
  const supabase = await createClient()

  const eventId = `event_${Date.now()}_${Math.random().toString(36).substring(7)}`
  const event: HandoffEvent = {
    id: eventId,
    handoffId,
    type,
    userId,
    message: options?.message,
    metadata: options?.metadata,
    createdAt: new Date().toISOString(),
  }

  await supabase.from('handoff_events').insert({
    id: event.id,
    handoff_id: handoffId,
    type: event.type,
    user_id: userId,
    message: event.message,
    metadata: event.metadata ? JSON.stringify(event.metadata) : null,
    created_at: event.createdAt,
  })

  return event
}

/**
 * Get user workspace role (helper function)
 */
async function getUserWorkspaceRole(
  workspaceId: string,
  userId: string
): Promise<'owner' | 'admin' | 'member' | 'viewer' | null> {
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
