'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { RoutineShareModal } from './routine-share-modal'

const ROUTINE_LABELS: Record<string, string> = {
  inbox_clean: 'Clean inbox',
  billing_alignment: 'Check billing access',
  ticket_closure: 'Close stale tickets',
  dev_check: 'Check failing tests',
  custom: 'Routine',
}

const OUTCOME_LABELS: Record<string, string> = {
  no_action: 'Checked today',
  created_approval: 'Needs approval',
  executed: 'Done',
  blocked: 'Paused',
  failed: 'Needs attention',
}

type RoutineRow = {
  id: string
  routine_type: string
  schedule: string
  active: boolean
  last_outcome: string | null
  next_run_at: string | null
}

export function RoutinesListClient({
  orgId,
  list,
}: {
  orgId: string
  list: RoutineRow[]
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const installCode = searchParams.get('install')
  const [installing, setInstalling] = useState(false)
  const [shareRoutine, setShareRoutine] = useState<RoutineRow | null>(null)

  useEffect(() => {
    if (!installCode || !/^[a-zA-Z0-9]{6,16}$/.test(installCode) || installing) return
    setInstalling(true)
    const src = searchParams.get('src')
    fetch(`/api/org/${orgId}/routines/install-template`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ template_code: installCode }),
    })
      .then((res) => res.json())
      .then((data) => {
        fetch('/api/metrics/onboarding-event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ eventType: 'template_install_started' }),
        }).catch(() => {})
        if (data.status === 'connect_required' && data.cta_url) {
          window.location.href = data.cta_url
          return
        }
        if (data.status === 'awaiting_approval' && data.approval_id) {
          router.replace(`/app/approvals?highlight=${data.approval_id}`)
          return
        }
        if (data.status === 'needs_choice' && data.approval_id) {
          router.replace(`/app/approvals?highlight=${data.approval_id}`)
          return
        }
        const params = new URLSearchParams()
        if (src) params.set('src', src)
        router.replace(`/app/routines${params.toString() ? `?${params}` : ''}`)
      })
      .catch(() => {
        const params = new URLSearchParams()
        if (src) params.set('src', src)
        router.replace(`/app/routines${params.toString() ? `?${params}` : ''}`)
      })
      .finally(() => setInstalling(false))
  }, [orgId, installCode, installing, router, searchParams])

  return (
    <>
      {list.length === 0 ? (
        <p className="text-sm text-slate-500">
          No routines yet. Use the operator to add one (e.g. &quot;Every morning clean my inbox&quot;).
        </p>
      ) : (
        <ul className="space-y-3">
          {list.map((r) => (
            <li key={r.id} className="rounded-lg border border-slate-200 p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    {ROUTINE_LABELS[r.routine_type] ?? r.routine_type}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {r.schedule.replace(/@/g, ' ')} · {r.active ? 'On' : 'Off'}
                  </p>
                  {r.last_outcome && (
                    <p className="text-xs text-slate-600 mt-1">
                      {OUTCOME_LABELS[r.last_outcome] ?? r.last_outcome}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShareRoutine(r)}
                  className="shrink-0 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-slate-200 text-sm text-slate-600"
                >
                  Share
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {shareRoutine && (
        <RoutineShareModal
          orgId={orgId}
          routineId={shareRoutine.id}
          routineType={shareRoutine.routine_type}
          onClose={() => setShareRoutine(null)}
        />
      )}
      <p className="mt-4">
        <Link
          href="/app/operator"
          className="text-sm font-medium text-slate-600 hover:text-slate-800 min-h-[44px] inline-flex items-center"
        >
          Back to Operator
        </Link>
      </p>
    </>
  )
}
