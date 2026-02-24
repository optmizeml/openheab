/**
 * ExecutionOS — Optional p95 latency badge. Server component.
 */

export function LatencyBadge({ p95Ms }: { p95Ms?: number | null }) {
  if (p95Ms == null || p95Ms <= 0) return null
  return (
    <span className="inline-flex items-center rounded px-2 py-0.5 text-xs text-slate-500 bg-slate-50">
      p95 {Math.round(p95Ms)}ms
    </span>
  )
}
