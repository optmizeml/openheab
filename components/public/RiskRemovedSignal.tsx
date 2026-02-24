/**
 * ExecutionOS v2.6 — Risk removed signal. No fake metrics.
 */

export function RiskRemovedSignal({
  riskDelta,
  stabilityImproved,
}: {
  riskDelta: number
  stabilityImproved?: boolean
}) {
  if (riskDelta <= 0 && !stabilityImproved) return null
  return (
    <div className="text-sm text-slate-700 space-y-1">
      {riskDelta > 0 && <p>Risk reduced.</p>}
      {stabilityImproved && <p>Stability increased.</p>}
    </div>
  )
}
