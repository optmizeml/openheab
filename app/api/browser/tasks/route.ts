export const dynamic = 'force-dynamic'
/**
 * Browser Tasks API
 * 
 * Create and manage browser tasks for Chrome extension execution
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getDefaultIdentity } from '@/lib/executeos/identity/vault'
import { checkPermission } from '@/lib/executeos/permissions/engine'
import crypto from 'crypto'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export interface BrowserTaskStep {
  type: 'navigate' | 'click' | 'type' | 'select' | 'wait' | 'screenshot' | 'extract'
  selector?: string
  value?: string
  options?: Record<string, any>
}

export interface BrowserTask {
  id: string
  identityId: string
  browserSessionId?: string
  url: string
  steps: BrowserTaskStep[]
  requiresApproval: boolean
  idempotencyKey?: string
  status: 'pending' | 'queued' | 'executing' | 'awaiting_approval' | 'approved' | 'completed' | 'failed' | 'cancelled'
  resultJson?: any
  proofJson?: any
  errorMessage?: string
  createdAt: string
}

/**
 * POST /api/browser/tasks
 * Create a new browser task
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const {
      identityId,
      url,
      steps,
      requiresApproval = false,
      idempotencyKey,
    } = body

    if (!url || !steps || !Array.isArray(steps)) {
      return NextResponse.json(
        { error: 'url and steps (array) are required' },
        { status: 400 }
      )
    }

    // Get identity (use provided or default)
    const identity = identityId
      ? await (await import('@/lib/executeos/identity/vault')).getIdentityById(identityId)
      : await getDefaultIdentity(user.id)

    if (!identity) {
      return NextResponse.json({ error: 'Identity not found' }, { status: 404 })
    }

    // Check permission for browser operations
    const permissionCheck = await checkPermission(
      identity.id,
      'browser',
      'SUBMIT', // Browser tasks typically require SUBMIT permission
      { service: 'browser' }
    )

    if (!permissionCheck.allowed) {
      return NextResponse.json(
        {
          error: 'Permission denied',
          reason: permissionCheck.reason,
          requiresApproval: true,
        },
        { status: 403 }
      )
    }

    // Check for existing task with same idempotency key
    if (idempotencyKey) {
      const { data: existingTask } = await supabase
        .from('browser_tasks')
        .select('id, status')
        .eq('idempotency_key', idempotencyKey)
        .eq('identity_id', identity.id)
        .single()

      if (existingTask) {
        return NextResponse.json({
          success: true,
          taskId: existingTask.id,
          status: existingTask.status,
          message: 'Task already exists',
        })
      }
    }

    // Get active browser session for identity
    const { data: browserSession } = await supabase
      .from('browser_sessions')
      .select('id')
      .eq('identity_id', identity.id)
      .eq('status', 'paired')
      .order('last_seen_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    // Create task
    const { data: task, error } = await supabase
      .from('browser_tasks')
      .insert({
        identity_id: identity.id,
        browser_session_id: browserSession?.id || null,
        url,
        steps,
        requires_approval: requiresApproval || permissionCheck.requiresApproval || false,
        idempotency_key: idempotencyKey || crypto.randomUUID(),
        status: requiresApproval || permissionCheck.requiresApproval ? 'awaiting_approval' : 'pending',
      })
      .select()
      .single()

    if (error) {
      console.error('[BrowserTasks] Error creating task:', error)
      return NextResponse.json({ error: 'Failed to create task' }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      taskId: task.id,
      status: task.status,
      requiresApproval: task.requires_approval,
    })
  } catch (error: any) {
    console.error('[BrowserTasks] Error:', error)
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 })
  }
}

/**
 * GET /api/browser/tasks
 * Get tasks for current user/identity (for polling/SSE)
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const identityId = searchParams.get('identityId')
    const status = searchParams.get('status')
    const deviceId = searchParams.get('deviceId') // For extension polling

    // Get identity
    const identity = identityId
      ? await (await import('@/lib/executeos/identity/vault')).getIdentityById(identityId)
      : await getDefaultIdentity(user.id)

    if (!identity) {
      return NextResponse.json({ error: 'Identity not found' }, { status: 404 })
    }

    // Build query
    let query = supabase
      .from('browser_tasks')
      .select('*')
      .eq('identity_id', identity.id)
      .order('created_at', { ascending: false })
      .limit(50)

    if (status) {
      query = query.eq('status', status)
    }

    // If deviceId provided, filter by browser session
    if (deviceId) {
      const { data: session } = await supabase
        .from('browser_sessions')
        .select('id')
        .eq('identity_id', identity.id)
        .eq('device_id', deviceId)
        .eq('status', 'paired')
        .single()

      if (session) {
        query = query.eq('browser_session_id', session.id)
      }
    }

    const { data: tasks, error } = await query

    if (error) {
      console.error('[BrowserTasks] Error fetching tasks:', error)
      return NextResponse.json({ error: 'Failed to fetch tasks' }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      tasks: (tasks || []).map(mapTaskFromDb),
    })
  } catch (error: any) {
    console.error('[BrowserTasks] Error:', error)
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 })
  }
}

/**
 * PUT /api/browser/tasks/[id]
 * Update task status (approve, complete, fail)
 */
export async function PUT(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { taskId, status, resultJson, proofJson, errorMessage } = body

    if (!taskId || !status) {
      return NextResponse.json({ error: 'taskId and status are required' }, { status: 400 })
    }

    // Get task and verify ownership
    const { data: task } = await supabase
      .from('browser_tasks')
      .select('identity_id')
      .eq('id', taskId)
      .single()

    if (!task) {
      return NextResponse.json({ error: 'Task not found' }, { status: 404 })
    }

    // Verify identity ownership
    const { data: identity } = await supabase
      .from('identities')
      .select('user_id')
      .eq('id', task.identity_id)
      .single()

    if (!identity || identity.user_id !== user.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
    }

    // Update task
    const updateData: any = {
      status,
      updated_at: new Date().toISOString(),
    }

    if (status === 'approved') {
      updateData.approved_at = new Date().toISOString()
      updateData.status = 'queued' // Move to queue after approval
    }

    if (status === 'completed') {
      updateData.completed_at = new Date().toISOString()
      if (resultJson) updateData.result_json = resultJson
      if (proofJson) updateData.proof_json = proofJson
    }

    if (status === 'failed') {
      if (errorMessage) updateData.error_message = errorMessage
    }

    const { data: updatedTask, error } = await supabase
      .from('browser_tasks')
      .update(updateData)
      .eq('id', taskId)
      .select()
      .single()

    if (error) {
      console.error('[BrowserTasks] Error updating task:', error)
      return NextResponse.json({ error: 'Failed to update task' }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      task: mapTaskFromDb(updatedTask),
    })
  } catch (error: any) {
    console.error('[BrowserTasks] Error:', error)
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 })
  }
}

function mapTaskFromDb(row: any): BrowserTask {
  return {
    id: row.id,
    identityId: row.identity_id,
    browserSessionId: row.browser_session_id,
    url: row.url,
    steps: row.steps,
    requiresApproval: row.requires_approval,
    idempotencyKey: row.idempotency_key,
    status: row.status,
    resultJson: row.result_json,
    proofJson: row.proof_json,
    errorMessage: row.error_message,
    createdAt: row.created_at,
  }
}
