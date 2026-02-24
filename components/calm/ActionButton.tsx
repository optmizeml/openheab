/**
 * Calm design — One primary per screen. Destructive never primary.
 */

import type { ReactNode } from 'react'

export function ActionButton({
  children,
  onClick,
  primary = false,
  disabled = false,
  disabledReason,
}: {
  children: ReactNode
  onClick?: () => void
  primary?: boolean
  disabled?: boolean
  disabledReason?: string
}) {
  const base = 'w-full rounded px-4 py-3 text-sm focus:outline-none'
  const styles = primary
    ? 'bg-slate-900 text-white'
    : 'bg-slate-100 text-slate-800 border border-slate-200'
  const disabledStyles = disabled ? 'opacity-60 cursor-not-allowed' : ''

  return (
    <div>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={`${base} ${styles} ${disabledStyles}`}
      >
        {children}
      </button>
      {disabled && disabledReason ? (
        <p className="mt-1 text-xs text-slate-500">{disabledReason}</p>
      ) : null}
    </div>
  )
}
