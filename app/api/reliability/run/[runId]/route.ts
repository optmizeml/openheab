/**
 * Run snapshot for reconnect and diagnostics.
 * Allowed when: test mode, RELIABILITY_DEBUG=1, or authenticated user owns the goal for this run.
 * In-memory cache per (userId, runId), TTL 800ms, to prevent excessive polling.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

const DEBUG_ALLOWED = process.env.NODE_ENV === 'test' || process.env.RELIABILITY_DEBUG === '1'
const SNAPSHOT_CACHE_TTL_MS = 800

const snapshotCache = new Map<string, { body: unknown; expiresAt: number }>()

function cacheKey(userId: string, runId: string): string {
  return `${userId}:${runId}`
}

export async function GET(
  request: NextRequest,
  { params }: { params: { runId: string } }
) {
  const runId = params.runId
  if (!runId) {
    return NextResponse.json({ error: 'runId required' }, { status: 400 })
  }

  const supabase = await createClient()
  let userId: string | null = null
  if (!DEBUG_ALLOWED) {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Not available' }, { status: 404 })
    }
    userId = user.id
    const { data: runRow } = await supabase
      .from('execution_runs')
      .select('goal_id')
      .eq('id', runId)
      .single()
    const goalId = (runRow as { goal_id?: string } | null)?.goal_id
    if (!goalId) {
      return NextResponse.json({ error: 'Run not found' }, { status: 404 })
    }
    const { data: goal } = await supabase
      .from('goals')
      .select('id')
      .eq('id', goalId)
      .eq('user_id', user.id)
      .single()
    if (!goal) {
      return NextResponse.json({ error: 'Not available' }, { status: 404 })
    }
    const key = cacheKey(userId, runId)
    const cached = snapshotCache.get(key)
    if (cached && Date.now() < cached.expiresAt) {
      return NextResponse.json(cached.body)
    }
  }

  const { data: run, error: runErr } = await supabase
    .from('execution_runs')
    .select('id, goal_id, status, metadata, started_at, ended_at, execution_plan')
    .eq('id', runId)
    .single()

  if (runErr || !run) {
    return NextResponse.json({ error: 'Run not found' }, { status: 404 })
  }

  const meta = (run as { metadata?: Record<string, unknown> }).metadata || {}
  const { data: lastEvent } = await supabase
    .from('execution_events')
    .select('created_at')
    .eq('run_id', runId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  const { data: eventsData } = await supabase
    .from('execution_events')
    .select('data_json, kind')
    .eq('run_id', runId)
  let proofAnchorCount = 0
  let sideEffectCount = 0
  const steps = (run as { execution_plan?: unknown[] }).execution_plan ?? []
  if (Array.isArray(steps)) {
    const { isSideEffectAction } = await import('@/lib/executeos/reliability-terminal')
    for (const s of steps) {
      const t = (s as { action?: { type?: string }; requiredCapabilities?: string[] })?.action?.type
        ?? (s as { requiredCapabilities?: string[] })?.requiredCapabilities?.[0]
      if (t && isSideEffectAction(t)) sideEffectCount++
    }
  }
  const evList = (eventsData || []) as { data_json?: Record<string, unknown> }[]
  const { hasProofAnchor } = await import('@/lib/executeos/reliability-terminal')
  for (const ev of evList) {
    if (hasProofAnchor(ev.data_json)) proofAnchorCount++
  }

  const snapshot = {
    runId: (run as { id: string }).id,
    goalId: (run as { goal_id: string }).goal_id,
    status: (run as { status: string }).status,
    terminal: meta.terminal ?? null,
    currentStrategy: meta.currentStrategy ?? null,
    strategiesTried: meta.strategiesTried ?? null,
    strategyStartedAt: meta.strategyStartedAt ?? null,
    lastEventAt: (lastEvent as { created_at?: string } | null)?.created_at ?? null,
    lastEmittedKind: null,
    side_effect_count: sideEffectCount,
    proof_anchor_count: proofAnchorCount,
    isStepStalled: null,
    isStrategyTimedOut: null,
    isRunTimedOut: null,
    startedAt: (run as { started_at?: string }).started_at ?? null,
    endedAt: (run as { ended_at?: string }).ended_at ?? null,
    verificationInstructions: (meta.verificationInstructions as string) ?? (meta.verification_instructions as string) ?? null,
    needsYouInstruction: (meta.needs_you_instruction as string) ?? (meta.reason as string) ?? (meta.instruction as string) ?? null,
  }

  if (userId) {
    const key = cacheKey(userId, runId)
    snapshotCache.set(key, { body: snapshot, expiresAt: Date.now() + SNAPSHOT_CACHE_TTL_MS })
    if (snapshotCache.size > 10_000) {
      const now = Date.now()
      for (const [k, v] of snapshotCache.entries()) {
        if (v.expiresAt < now) snapshotCache.delete(k)
      }
    }
  }

  return NextResponse.json(snapshot)
}
