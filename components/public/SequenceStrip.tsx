/**
 * ExecutionOS v2.6 — Sequence strip. [ Payment ] → [ Subscription ] → [ Access ]. Filled / hollow / diverged.
 */

export type StepStatus = 'completed' | 'missing' | 'diverged'

export function SequenceStrip({
  steps,
}: {
  steps: { label: string; status: StepStatus }[]
}) {
  return (
    <div className="flex items-center gap-1 flex-wrap text-xs">
      {steps.map((step, i) => (
        <span key={i} className="flex items-center gap-1">
          <span
            className={
              step.status === 'completed'
                ? 'rounded-full bg-slate-800 w-2 h-2'
                : step.status === 'diverged'
                  ? 'rounded-full bg-red-500 w-2 h-2 ring-1 ring-red-300'
                  : 'rounded-full border border-slate-400 w-2 h-2 bg-transparent'
            }
            aria-hidden
          />
          <span className="text-slate-700">{step.label}</span>
          {i < steps.length - 1 ? (
            <span className="text-slate-400 mx-0.5" aria-hidden>→</span>
          ) : null}
        </span>
      ))}
    </div>
  )
}

/**
 * Derive billing sequence steps from billing_status string.
 */
export function billingSequenceSteps(billing_status: string | null | undefined): { label: string; status: StepStatus }[] {
  const s = (billing_status ?? '').toLowerCase()
  return [
    { label: 'Payment', status: s.includes('paid') || s.includes('payment') || s.includes('active') ? 'completed' : 'missing' },
    { label: 'Subscription', status: s.includes('subscription') || s.includes('active') || s.includes('granted') ? 'completed' : s.includes('cancel') ? 'diverged' : 'missing' },
    { label: 'Access', status: s.includes('granted') || s.includes('access') ? 'completed' : s.includes('revoked') ? 'diverged' : 'missing' },
  ]
}

/** Map API sequence_status (done|missing|conflict) to strip StepStatus. */
export function sequenceStatusToSteps(sequence_status: { payment: string; subscription: string; access: string }): { label: string; status: StepStatus }[] {
  const toStatus = (s: string): StepStatus => (s === 'done' ? 'completed' : s === 'conflict' ? 'diverged' : 'missing')
  return [
    { label: 'Payment', status: toStatus(sequence_status.payment) },
    { label: 'Subscription', status: toStatus(sequence_status.subscription) },
    { label: 'Access', status: toStatus(sequence_status.access) },
  ]
}
