/**
 * ExecutionOS v3.2 — Tasks list. Last 20. Status + next step. Mobile-first.
 */

import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { redirect } from 'next/navigation'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

function statusLabel(status: string): string {
  switch (status) {
    case 'needs_user_action':
      return 'Needs action'
    case 'planned':
      return 'Needs action'
    case 'executing':
      return 'In progress'
    case 'completed':
      return 'Completed'
    case 'blocked':
      return 'Blocked'
    default:
      return 'Queued'
  }
}

export default async function TasksPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: member } = await supabase
    .from('organization_members')
    .select('organization_id')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()

  const orgId = (member as { organization_id?: string } | null)?.organization_id
  if (!orgId) {
    return (
      <main className="min-h-screen bg-white p-4 max-w-lg mx-auto">
        <p className="text-base font-medium text-slate-900 mb-4">Tasks</p>
        <p className="text-sm text-slate-500">No organization.</p>
      </main>
    )
  }

  const service = createServiceClient()
  const { data: tasks } = await service
    .from('task_requests')
    .select('id, status, plan_summary, explanation, created_at')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false })
    .limit(20)

  const list = (tasks ?? []) as Array<{
    id: string
    status: string
    plan_summary: string | null
    explanation: Record<string, unknown> | null
    created_at: string
  }>

  return (
    <main className="min-h-screen bg-white p-4 max-w-lg mx-auto">
      <p className="text-base font-medium text-slate-900 mb-4">Tasks</p>
      {list.length === 0 ? (
        <p className="text-sm text-slate-500">No tasks yet.</p>
      ) : (
        <ul className="space-y-2" role="list">
          {list.map((task) => {
            const needsAction = task.status === 'needs_user_action' || task.status === 'planned'
            return (
              <li
                key={task.id}
                className="rounded-lg border border-slate-200 bg-white p-3"
              >
                <p className="text-sm font-medium text-slate-800">
                  {statusLabel(task.status)}
                </p>
                {task.plan_summary && (
                  <p className="text-xs text-slate-600 mt-1">{task.plan_summary}</p>
                )}
                {needsAction && (
                  <Link
                    href="/approvals"
                    className="mt-2 inline-block text-sm font-medium text-slate-900 underline hover:no-underline"
                  >
                    Open Action required
                  </Link>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </main>
  )
}
