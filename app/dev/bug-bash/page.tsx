/**
 * Bug Bash harness (Step 0): repro state, events, router output, Record Repro.
 * Route: /dev/bug-bash
 */

'use client'

import { useState, useEffect, useCallback } from 'react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { getWidgetClickLog, clearWidgetClickLog, type WidgetClickEntry } from '@/lib/executeos/widget-click-log'

type Trace = {
  requestId: string
  timestamp: string
  input?: { message: string; executionEnabled?: boolean; runId?: string }
  routerDecision?: {
    mode: string
    domain: string
    actionability?: string
    confidence?: { mode?: number; domain?: number; actionability?: number }
    requiresClarification?: boolean
    clarificationQuestion?: string
  }
  intentMode?: string
  outcome?: { type?: string; planSteps?: number; executionStarted?: boolean }
  timings?: { total_ms?: number }
  errors?: string[]
}

type Goal = { id: string; intent_text?: string; status?: string; created_at?: string }
type ExecEvent = { id: string; kind?: string; message?: string; ts?: string; data?: Record<string, unknown> }

const BUG_BASH_STATE_KEY = 'executeos_bug_bash_state'

export default function DevBugBashPage() {
  const [traces, setTraces] = useState<Trace[]>([])
  const [lastTrace, setLastTrace] = useState<Trace | null>(null)
  const [goals, setGoals] = useState<Goal[]>([])
  const [selectedGoalId, setSelectedGoalId] = useState<string>('')
  const [events, setEvents] = useState<ExecEvent[]>([])
  const [widgetLog, setWidgetLog] = useState<WidgetClickEntry[]>([])
  const [stateSnapshot, setStateSnapshot] = useState<{
    threadId?: string
    goalId?: string
    runId?: string
    selectedMode?: string
    selectedConfidence?: string
  }>({})
  const [loading, setLoading] = useState(true)
  const [eventsLoading, setEventsLoading] = useState(false)

  const loadTraces = useCallback(async () => {
    try {
      const res = await fetch('/api/dev/trace?limit=50')
      const data = await res.json()
      const list = data.traces || []
      setTraces(list)
      if (list.length > 0) setLastTrace(list[list.length - 1])
    } catch (e) {
      console.error(e)
    }
  }, [])

  const loadGoals = useCallback(async () => {
    try {
      const res = await fetch('/api/goals')
      const data = await res.json()
      if (data.ok && data.goals) {
        setGoals(data.goals)
        if (!selectedGoalId && data.goals.length > 0)
          setSelectedGoalId(data.goals[0].id)
      }
    } catch (e) {
      console.error(e)
    }
  }, [selectedGoalId])

  const loadEvents = useCallback(async (goalId: string) => {
    if (!goalId) return
    setEventsLoading(true)
    try {
      const res = await fetch(`/api/goals/${goalId}/events`)
      const data = await res.json()
      setEvents(data.events || [])
    } catch (e) {
      console.error(e)
    } finally {
      setEventsLoading(false)
    }
  }, [])

  useEffect(() => {
    (async () => {
      setLoading(true)
      await Promise.all([loadTraces(), loadGoals()])
      setLoading(false)
    })()
  }, [loadTraces, loadGoals])

  useEffect(() => {
    if (selectedGoalId) loadEvents(selectedGoalId)
  }, [selectedGoalId, loadEvents])

  useEffect(() => {
    setWidgetLog(getWidgetClickLog(200))
    const t = setInterval(() => setWidgetLog(getWidgetClickLog(200)), 2000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    try {
      const raw = typeof window !== 'undefined' ? localStorage.getItem(BUG_BASH_STATE_KEY) : null
      if (raw) setStateSnapshot(JSON.parse(raw))
    } catch {}
  }, [])

  const recordRepro = useCallback(() => {
    const bundle = {
      timestamp: new Date().toISOString(),
      stateSnapshot: {
        ...stateSnapshot,
        selectedGoalId,
      },
      lastRouterOutput: lastTrace?.routerDecision
        ? {
            mode: lastTrace.routerDecision.mode,
            domain: lastTrace.routerDecision.domain,
            actionability: lastTrace.routerDecision.actionability,
            confidence: lastTrace.routerDecision.confidence,
            requiresClarification: lastTrace.routerDecision.requiresClarification,
            clarificationQuestion: lastTrace.routerDecision.clarificationQuestion,
          }
        : null,
      lastTraceInput: lastTrace?.input ?? null,
      lastExecutionPlanSummary: lastTrace?.outcome ?? null,
      lastProofAnchors: events
        .filter((e) => e.data && (e.data.messageId || e.data.eventId || (e.data as any).stripeEventId))
        .map((e) => ({ eventId: e.id, ...e.data })),
      lastEvents: events.slice(-50),
      widgetClickLog: widgetLog.slice(-50),
      tracesCount: traces.length,
    }
    const json = JSON.stringify(bundle, null, 2)
    if (typeof window !== 'undefined') {
      localStorage.setItem('executeos_repro_bundle', json)
      const blob = new Blob([json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `executeos-repro-${Date.now()}.json`
      a.click()
      URL.revokeObjectURL(url)
    }
  }, [stateSnapshot, selectedGoalId, lastTrace, events, widgetLog, traces])

  if (loading) {
    return (
      <div className="p-8 max-w-6xl mx-auto">
        <p className="text-muted-foreground">Loading…</p>
      </div>
    )
  }

  return (
    <div className="p-8 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Bug Bash</h1>
      <p className="text-muted-foreground text-sm">
        Current context, last 50 events, router output, execution plan, proof anchors, and widget click log. Use Record Repro to export a JSON bundle.
      </p>

      <Card className="p-4">
        <h2 className="font-semibold mb-2">Context (from snapshot / selection)</h2>
        <div className="grid grid-cols-2 gap-2 text-sm font-mono">
          <div><span className="text-muted-foreground">threadId:</span> {stateSnapshot.threadId ?? '—'}</div>
          <div><span className="text-muted-foreground">goalId:</span> {(stateSnapshot.goalId ?? selectedGoalId) || '—'}</div>
          <div><span className="text-muted-foreground">runId:</span> {stateSnapshot.runId ?? '—'}</div>
          <div><span className="text-muted-foreground">selectedMode:</span> {stateSnapshot.selectedMode ?? '—'}</div>
          <div><span className="text-muted-foreground">selectedConfidence:</span> {stateSnapshot.selectedConfidence ?? '—'}</div>
        </div>
        <p className="text-xs text-muted-foreground mt-2">
          Snapshot is read from localStorage key <code>{BUG_BASH_STATE_KEY}</code>. The main app can write here when context changes.
        </p>
      </Card>

      <Card className="p-4">
        <h2 className="font-semibold mb-2">Last router output + reasons</h2>
        {lastTrace?.routerDecision ? (
          <pre className="text-xs bg-muted p-3 rounded overflow-auto max-h-48">
            {JSON.stringify(lastTrace.routerDecision, null, 2)}
          </pre>
        ) : (
          <p className="text-muted-foreground text-sm">No router output yet. Send a message in the app and refresh.</p>
        )}
      </Card>

      <Card className="p-4">
        <h2 className="font-semibold mb-2">Last execution plan summary</h2>
        {lastTrace?.outcome ? (
          <pre className="text-xs bg-muted p-3 rounded overflow-auto max-h-32">
            {JSON.stringify(lastTrace.outcome, null, 2)}
          </pre>
        ) : (
          <p className="text-muted-foreground text-sm">No plan summary in last trace.</p>
        )}
      </Card>

      <Card className="p-4">
        <h2 className="font-semibold mb-2">Last proof anchors</h2>
        {events.some((e) => e.data && (e.data as any).messageId) ? (
          <ul className="text-sm space-y-1">
            {events
              .filter((e) => e.data && ((e.data as any).messageId || (e.data as any).eventId || (e.data as any).stripeEventId))
              .slice(-10)
              .map((e) => (
                <li key={e.id} className="font-mono text-xs">
                  {e.id}: {JSON.stringify(e.data)}
                </li>
              ))}
          </ul>
        ) : (
          <p className="text-muted-foreground text-sm">No proof anchors in recent events.</p>
        )}
      </Card>

      <Card className="p-4">
        <h2 className="font-semibold mb-2">Goal & last 50 events</h2>
        <select
          className="border rounded px-2 py-1 text-sm mb-2"
          value={selectedGoalId}
          onChange={(e) => setSelectedGoalId(e.target.value)}
        >
          <option value="">Select goal</option>
          {goals.map((g) => (
            <option key={g.id} value={g.id}>{g.intent_text || g.id}</option>
          ))}
        </select>
        {eventsLoading ? (
          <p className="text-muted-foreground text-sm">Loading events…</p>
        ) : (
          <pre className="text-xs bg-muted p-3 rounded overflow-auto max-h-64">
            {events.length === 0 ? 'No events' : JSON.stringify(events.slice(-50).map((e) => ({ id: e.id, ts: e.ts, kind: e.kind, message: e.message })), null, 2)}
          </pre>
        )}
      </Card>

      <Card className="p-4">
        <h2 className="font-semibold mb-2">UI widget click log (last 200)</h2>
        <div className="flex gap-2 mb-2">
          <Button size="sm" variant="outline" onClick={() => { clearWidgetClickLog(); setWidgetLog([]); }}>
            Clear log
          </Button>
        </div>
        {widgetLog.length === 0 ? (
          <p className="text-muted-foreground text-sm">No widget clicks recorded. Clicks from the main app will appear here.</p>
        ) : (
          <ul className="text-xs space-y-1 max-h-64 overflow-y-auto">
            {widgetLog.slice(-50).reverse().map((w, i) => (
              <li key={i} className="font-mono border-b border-border/50 py-1">
                <span className="text-muted-foreground">{w.timestamp}</span> {w.widgetId} ({w.label}) → thread={w.threadId ?? '—'} goal={w.goalId ?? '—'} run={w.runId ?? '—'} actionId={w.clientActionId}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="p-4">
        <h2 className="font-semibold mb-2">Record Repro</h2>
        <p className="text-sm text-muted-foreground mb-2">
          Exports a JSON bundle: router output, last trace input, state snapshot, last events, widget log. Saves to localStorage and downloads a file.
        </p>
        <Button onClick={recordRepro}>Record Repro</Button>
      </Card>
    </div>
  )
}
