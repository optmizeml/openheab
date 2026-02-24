/**
 * OpenHeab — Trust strip. Three items, mobile-first.
 * Never runs without approval • Shareable proof • Does not share accounts
 */

'use client'

function CheckIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden className="flex-shrink-0">
      <path d="M13 4L6 11L3 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function ShieldIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden className="flex-shrink-0">
      <path d="M8 2L2 4v4c0 4 2.5 6 6 8 3.5-2 6-4 6-8V4l-6-2z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" fill="none" />
    </svg>
  )
}

function LockIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden className="flex-shrink-0">
      <rect x="3" y="7" width="10" height="6" rx="1" stroke="currentColor" strokeWidth="1.5" fill="none" />
      <path d="M4 7V5a4 4 0 018 0v2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

const items = [
  { icon: ShieldIcon, text: 'Never runs without approval' },
  { icon: CheckIcon, text: 'Shareable proof' },
  { icon: LockIcon, text: 'Does not share your accounts' },
] as const

interface TrustStripProps {
  /** Dark background (light text) vs light (dark text) */
  variant?: 'dark' | 'light'
  className?: string
}

export function TrustStrip({ variant = 'dark', className = '' }: TrustStripProps) {
  const textClass = variant === 'dark' ? 'text-[#9CA3AF]' : 'text-slate-600'
  const borderClass = variant === 'dark' ? 'border-[#1A222C]' : 'border-slate-200'
  const bgClass = variant === 'dark' ? 'bg-[#1A222C]/50' : 'bg-slate-50'
  const iconClass = variant === 'dark' ? 'text-[#00C26F]' : 'text-emerald-600'

  return (
    <div className={`border-b ${borderClass} ${bgClass} ${className}`}>
      <div className="max-w-4xl mx-auto px-4 py-3">
        <ul className="flex flex-col sm:flex-row sm:flex-wrap gap-3 sm:gap-6 sm:justify-center items-start sm:items-center" role="list">
          {items.map(({ icon: Icon, text }) => (
            <li key={text} className={`flex items-center gap-2 text-sm ${textClass}`}>
              <span className={iconClass}><Icon /></span>
              <span>{text}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
