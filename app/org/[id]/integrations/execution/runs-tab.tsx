/**
 * Runs tab component for execution dashboard.
 */

import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'

export async function RunsTab({ organizationId }: { organizationId: string }) {
  const supabase = await createClient()
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()

  let query = supabase
    .from('execution_runs')
    .select('id, execution_event_id, plane, status, started_at, finished_at, last_error_code, idempotency_key')
    .eq('org_id', organizationId)
    .order('started_at', { ascending: false })
    .limit(100)
    .gte('started_at', since)

  const { data: runs, error } = await query

  if (error) {
    return <div className="text-sm text-slate-500">Error loading runs</div>
  }

  const runIds = (runs ?? []).map((r: { id: string }) => r.id)
  const stepsByRun: Record<string, unknown[]> = {}
  if (runIds.length > 0) {
    const { data: steps } = await supabase
      .from('execution_run_steps')
      .select('run_id, step_index, action_key, provider, result_status, safe_detail_json')
      .in('run_id', runIds)
      .order('step_index')
    for (const s of steps ?? []) {
      const rid = (s as { run_id: string }).run_id
      if (!stepsByRun[rid]) stepsByRun[rid] = []
      stepsByRun[rid].push(s)
    }
  }

  const runsWithSteps = (runs ?? []).map((r: { id: string } & Record<string, unknown>) => ({
    ...r,
    steps: stepsByRun[r.id] ?? [],
  }))

  return (
    <ul className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
      {!runsWithSteps || runsWithSteps.length === 0 ? (
        <li className="px-4 py-3 text-sm text-slate-500">No runs</li>
      ) : (
        (runsWithSteps as Array<{
          id: string
          execution_event_id: string | null
          plane: string
          status: string
          started_at: string
          finished_at: string | null
          last_error_code: string | null
          steps: Array<{ step_index: number; action_key: string; provider: string | null; result_status: string }>
        }>).slice(0, 50).map((r) => (
          <li key={r.id} className="px-4 py-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-medium text-slate-700">{r.plane}</span>
              <span className="text-xs px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">{r.status}</span>
              <span className="text-xs text-slate-500">{new Date(r.started_at).toLocaleString()}</span>
              {r.execution_event_id && (
                <Link href={`/verify/event/${r.execution_event_id}`} className="text-xs underline text-slate-600">
                  Verify
                </Link>
              )}
              {r.last_error_code && (
                <span className="text-xs text-red-600">Error: {r.last_error_code.slice(0, 60)}</span>
              )}
            </div>
            {r.steps && r.steps.length > 0 && (
              <div className="mt-2 text-xs text-slate-600">
                Steps: {r.steps.map((s) => `${s.action_key}${s.provider ? ` (${s.provider})` : ''}`).join(' → ')}
              </div>
            )}
          </li>
        ))
      )}
    </ul>
  )
}
