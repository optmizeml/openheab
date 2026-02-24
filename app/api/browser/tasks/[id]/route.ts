export const dynamic = 'force-dynamic'
/**
 * Browser Task Detail API
 * 
 * Get and update individual browser tasks
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * GET /api/browser/tasks/[id]
 * Get task by ID
 */
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: task, error } = await supabase
      .from('browser_tasks')
      .select('*')
      .eq('id', params.id)
      .single()

    if (error || !task) {
      return NextResponse.json({ error: 'Task not found' }, { status: 404 })
    }

    // Verify ownership
    const { data: identity } = await supabase
      .from('identities')
      .select('user_id')
      .eq('id', task.identity_id)
      .single()

    if (!identity || identity.user_id !== user.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
    }

    return NextResponse.json({
      success: true,
      task: {
        id: task.id,
        identityId: task.identity_id,
        browserSessionId: task.browser_session_id,
        url: task.url,
        steps: task.steps,
        requiresApproval: task.requires_approval,
        idempotencyKey: task.idempotency_key,
        status: task.status,
        resultJson: task.result_json,
        proofJson: task.proof_json,
        errorMessage: task.error_message,
        approvedAt: task.approved_at,
        completedAt: task.completed_at,
        createdAt: task.created_at,
        updatedAt: task.updated_at,
      },
    })
  } catch (error: any) {
    console.error('[BrowserTask] Error:', error)
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 })
  }
}
