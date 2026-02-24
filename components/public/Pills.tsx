/**
 * ExecutionOS — Compact pill UI. No jargon. Mobile-first.
 */

import type { ReactNode } from 'react'

const PILL_CLASS =
  'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium'

const DRIFT_STYLES: Record<string, string> = {
  aligned: 'bg-slate-100 text-slate-800',
  lagging: 'bg-amber-100 text-amber-800',
  diverged: 'bg-red-100 text-red-800',
}

const POLICY_STYLES: Record<string, string> = {
  proceed: 'bg-slate-100 text-slate-800',
  wait: 'bg-amber-100 text-amber-800',
  record_only: 'bg-slate-100 text-slate-600',
  reconcile: 'bg-red-100 text-red-800',
  ignore: 'bg-slate-100 text-slate-500',
}

export function DriftPill({ status }: { status: string }) {
  const style = DRIFT_STYLES[status] ?? 'bg-slate-100 text-slate-600'
  const label = status === 'aligned' ? 'Aligned' : status === 'lagging' ? 'Lagging' : 'Diverged'
  return <span className={`${PILL_CLASS} ${style}`}>{label}</span>
}

export function PolicyPill({ policy }: { policy: string }) {
  const style = POLICY_STYLES[policy] ?? 'bg-slate-100 text-slate-600'
  const label =
    policy === 'proceed'
      ? 'Proceed'
      : policy === 'wait'
        ? 'Wait'
        : policy === 'record_only'
          ? 'Record only'
          : policy === 'reconcile'
            ? 'Reconcile'
            : 'Ignore'
  return <span className={`${PILL_CLASS} ${style}`}>{label}</span>
}

export function ReliancePill({ level }: { level: string }) {
  const label =
    level === 'trusted'
      ? 'Trusted'
      : level === 'reliable'
        ? 'Reliable'
        : level === 'consistent'
          ? 'Consistent'
          : 'Verify'
  return (
    <span className={`${PILL_CLASS} bg-slate-100 text-slate-700`}>{label}</span>
  )
}

export function GenericPill({
  children,
  variant = 'neutral',
}: {
  children: ReactNode
  variant?: 'neutral' | 'success' | 'warn'
}) {
  const style =
    variant === 'success'
      ? 'bg-slate-100 text-slate-800'
      : variant === 'warn'
        ? 'bg-amber-100 text-amber-800'
        : 'bg-slate-100 text-slate-600'
  return <span className={`${PILL_CLASS} ${style}`}>{children}</span>
}
