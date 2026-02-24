'use client'

/**
 * Jarvis status line. Calm copy only.
 * "Everything handled." | "Needs attention." | "Connect one system."
 */

export type StatusLineState = 'handled' | 'attention' | 'connect'

export function StatusLine({ state }: { state: StatusLineState }) {
  const copy =
    state === 'handled'
      ? 'Everything handled.'
      : state === 'attention'
        ? 'Needs attention.'
        : 'Connect one system.'

  return (
    <p className="text-sm text-slate-600 mb-3" role="status">
      {state === 'handled' && <span className="text-emerald-600 aria-hidden" aria-hidden>● </span>}
      {state === 'attention' && <span className="text-amber-600 aria-hidden" aria-hidden>● </span>}
      {state === 'connect' && <span className="text-slate-400 aria-hidden" aria-hidden>● </span>}
      {copy}
    </p>
  )
}
