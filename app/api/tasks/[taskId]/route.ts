/**
 * ExecutionOS v3.2 — Get task by id (INTERNAL_UI). Returns status, plan_summary, explanation.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ taskId: string }> }
) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { taskId } = await params
    if (!taskId) return NextResponse.json({ error: 'taskId required' }, { status: 400 })

    const service = createServiceClient()
    const { data: task, error } = await service
      .from('task_requests')
      .select('id, organization_id, status, plan_summary, explanation, created_at, updated_at')
      .eq('id', taskId)
      .maybeSingle()

    if (error || !task) return NextResponse.json({ error: 'Task not found' }, { status: 404 })

    const orgId = (task as { organization_id: string }).organization_id
    const { data: member } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('organization_id', orgId)
      .eq('user_id', user.id)
      .maybeSingle()

    if (!member) return NextResponse.json({ error: 'Access denied' }, { status: 403 })

    const t = task as {
      id: string
      organization_id: string
      status: string
      plan_summary: string | null
      explanation: Record<string, unknown> | null
      created_at: string
      updated_at: string
    }
    return NextResponse.json({
      task_id: t.id,
      status: t.status,
      plan_summary: t.plan_summary ?? '',
      explanation: t.explanation ?? {},
      created_at: t.created_at,
      updated_at: t.updated_at,
    })
  } catch (e) {
    console.error('[Tasks GET]', e)
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}
