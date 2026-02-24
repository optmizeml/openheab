/**
 * ExecutionOS v2.6 — Trust Progress. Verify → Consistent → Reliable → Trusted. No gamification.
 */

const LEVELS = ['Verify', 'Consistent', 'Reliable', 'Trusted'] as const

export function TrustProgress({
  currentLevel,
  previousLevel,
}: {
  currentLevel: string
  previousLevel?: string | null
}) {
  const idx = LEVELS.findIndex((l) => l.toLowerCase() === currentLevel.toLowerCase())
  const currentIdx = idx >= 0 ? idx : 0
  const prevIdx = previousLevel ? LEVELS.findIndex((l) => l.toLowerCase() === previousLevel.toLowerCase()) : -1
  const improved = prevIdx >= 0 && currentIdx > prevIdx

  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-500">Trust Progress</p>
      <div className="flex items-center gap-2 flex-wrap">
        {LEVELS.map((label, i) => (
          <span
            key={label}
            className={
              i <= currentIdx
                ? 'text-slate-900 font-medium'
                : 'text-slate-400'
            }
          >
            {label}
          </span>
        ))}
      </div>
      {improved && <p className="text-xs text-slate-600">Confidence improved.</p>}
    </div>
  )
}
