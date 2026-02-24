/**
 * OpenHeab — Wordmark + optional ring symbol.
 * Premium, minimal. No gradients, no glow.
 */

'use client'

interface OpenHeabLogoProps {
  /** Show the ring symbol (continuous operation) next to wordmark */
  showSymbol?: boolean
  /** Size: affects both wordmark and symbol */
  size?: 'sm' | 'md' | 'lg'
  /** Light text on dark bg, or dark text on light bg */
  variant?: 'light' | 'dark'
  /** Symbol only (no wordmark) for tight headers */
  compact?: boolean
  className?: string
}

const sizeMap = { sm: 'text-lg', md: 'text-xl', lg: 'text-2xl' }
const symbolSizeMap = { sm: 16, md: 20, lg: 24 }

function RingSymbol({ size }: { size: 'sm' | 'md' | 'lg' }) {
  const s = symbolSizeMap[size]
  const r = s / 2 - 2
  const strokeWidth = Math.max(1.2, r / 6)
  return (
    <svg
      width={s}
      height={s}
      viewBox={`0 0 ${s} ${s}`}
      fill="none"
      aria-hidden
      className="flex-shrink-0 text-inherit"
    >
      <circle
        cx={s / 2}
        cy={s / 2}
        r={r}
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={`${2 * Math.PI * r * 0.85} ${2 * Math.PI * r * 0.15}`}
        strokeDashoffset={0}
      />
    </svg>
  )
}

export function OpenHeabLogo({
  showSymbol = true,
  size = 'md',
  variant = 'dark',
  compact = false,
  className = '',
}: OpenHeabLogoProps) {
  const textClass = variant === 'light'
    ? 'text-[#F5F7FA]'
    : 'text-slate-900 dark:text-[#F5F7FA]'

  if (compact) {
    return (
      <span
        className={`inline-flex items-center ${textClass} ${className}`}
        aria-label="OpenHeab"
      >
        <RingSymbol size={size} />
      </span>
    )
  }

  return (
    <span
      className={`inline-flex items-center gap-2 font-semibold tracking-tight ${sizeMap[size]} ${textClass} ${className}`}
      aria-label="OpenHeab"
    >
      {showSymbol && <RingSymbol size={size} />}
      <span className="font-bold">OpenHeab</span>
    </span>
  )
}
