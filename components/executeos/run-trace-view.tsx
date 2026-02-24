'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, RefreshCw, AlertCircle, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface TraceStep {
  id: string
  description: string
  status: string
}

interface TraceData {
  ok: boolean
  goalId: string
  runId: string | null
  status: string
  steps: TraceStep[]
  lastError: string | null
  needsFromUser: string | null
  proofAnchors: { id: string; kind: string }[]
  intentText?: string
  /** Because: &lt;intent → step&gt; (no PII) */
  stepBecause?: string
}

export function RunTraceView({ goalId }: { goalId: string }) {
  const router = useRouter()
  const [trace, setTrace] = useState<TraceData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const exportDebugBundle = () => {
    if (!trace) return
    const blob = new Blob([JSON.stringify(trace, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `trace-${trace.goalId}-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  useEffect(() => {
    let cancelled = false
    async function fetchTrace() {
      try {
        const res = await fetch(`/api/goals/${goalId}/trace`)
        if (!res.ok) throw new Error(await res.text())
        const data = await res.json()
        if (!cancelled) setTrace(data)
      } catch (e: any) {
        if (!cancelled) setError(e?.message || 'Failed to load trace')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    fetchTrace()
    return () => { cancelled = true }
  }, [goalId])

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto">
        <p className="text-slate-500">Loading trace…</p>
      </div>
    )
  }
  if (error || !trace) {
    return (
      <div className="max-w-2xl mx-auto">
        <p className="text-red-600">{error || 'No trace data'}</p>
        <Button variant="outline" className="mt-2" onClick={() => router.push(`/r/${goalId}`)}>
          Back to responsibility
        </Button>
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={() => router.push(`/r/${goalId}`)} className="gap-2">
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={exportDebugBundle} className="gap-2">
            <Download className="h-4 w-4" />
            Export trace (JSON)
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.location.reload()} className="gap-2">
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
        </div>
      </div>

      <h1 className="text-xl font-semibold text-slate-900">Run trace</h1>
      {trace.intentText && (
        <p className="text-sm text-slate-600">Intent: {trace.intentText}</p>
      )}

      <div className="rounded-lg border bg-white p-4 space-y-2">
        <div className="flex justify-between text-sm">
          <span className="text-slate-500">Status</span>
          <span className="font-medium">{trace.status}</span>
        </div>
        {trace.runId && (
          <div className="flex justify-between text-sm">
            <span className="text-slate-500">Run ID</span>
            <span className="font-mono text-xs">{trace.runId}</span>
          </div>
        )}
      </div>

      {trace.needsFromUser && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-medium text-amber-800">Waiting on you</p>
          <p className="text-sm text-amber-700 mt-1">{trace.needsFromUser}</p>
        </div>
      )}

      {trace.lastError && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 flex gap-2">
          <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-red-800">Last error</p>
            <p className="text-sm text-red-700 mt-1">{trace.lastError}</p>
          </div>
        </div>
      )}

      {trace.steps.length > 0 && (
        <div className="rounded-lg border bg-white p-4">
          {trace.stepBecause && (
            <p className="text-xs text-slate-500 mb-2" data-testid="step-because">{trace.stepBecause}</p>
          )}
          <h2 className="text-sm font-medium text-slate-700 mb-2">Steps</h2>
          <ul className="space-y-2">
            {trace.steps.map((s) => (
              <li key={s.id} className="flex justify-between text-sm">
                <span className="text-slate-700">{s.description || s.id}</span>
                <span className="text-slate-500">{s.status}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {trace.proofAnchors.length > 0 && (
        <div className="rounded-lg border bg-white p-4">
          <h2 className="text-sm font-medium text-slate-700 mb-2">Proof / honesty</h2>
          <ul className="space-y-1 text-sm text-slate-600">
            {trace.proofAnchors.map((p) => (
              <li key={p.id} className="font-mono text-xs">{p.kind}: {p.id}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
