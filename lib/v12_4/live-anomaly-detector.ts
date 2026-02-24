/**
 * V12.4 — Live Anomaly Monitor
 * Rolling 10-minute windows. Auto-throttle and auto-rollback triggers.
 * Does not modify execution core; only adjusts exposure and kill switch.
 */

import {
  getV12_3ExposureLevel,
  setV12_3ExposureLevel,
  setV12_3KillSwitchOverride,
  isV12_3KillSwitchActive,
} from '@/lib/v12_4/feature-flags'
import { shouldBlockExpansionDueToShadow } from '@/lib/v12_4/shadow-routing'

const WINDOW_MS = 10 * 60 * 1000 // 10 minutes
const ANOMALY_PERSIST_MS = 30 * 60 * 1000 // 30 minutes for auto-rollback
const STABLE_EXPANSION_MS = 24 * 60 * 60 * 1000 // 24 hours stable before +10%

const THRESHOLDS = {
  non_dead_end_min: 0.88,
  template_failure_max: 0.3,
  circuit_open_max: 0.25,
  throw_rate_max: 0.02,
  p95_latency_max_ms: 3000,
} as const

type RollingPoint = {
  ts: number
  first_command_non_dead_end?: number
  template_failure_rate?: number
  circuit_open_rate?: number
  routeExecutionPlan_throw_rate?: number
  p95_latency_ms?: number
}

const rolling: RollingPoint[] = []
const MAX_POINTS = 100

/** Reset rolling window (test only). */
export function clearRollingWindowForTesting(): void {
  rolling.length = 0
}

function pruneOld(now: number, windowMs: number): void {
  const cutoff = now - windowMs
  while (rolling.length > 0 && rolling[0].ts < cutoff) rolling.shift()
}

function addPoint(p: Partial<RollingPoint>): void {
  const now = Date.now()
  rolling.push({ ...p, ts: now } as RollingPoint)
  if (rolling.length > MAX_POINTS) rolling.shift()
  pruneOld(now, WINDOW_MS)
}

function avg(values: number[]): number {
  if (values.length === 0) return 0
  return values.reduce((a, b) => a + b, 0) / values.length
}

function p95(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const idx = Math.floor(sorted.length * 0.95)
  return sorted[idx] ?? 0
}

export interface AnomalySnapshot {
  non_dead_end: number
  template_failure_rate: number
  circuit_open_rate: number
  throw_rate: number
  p95_latency_ms: number
  sample_count: number
  in_window: boolean
}

/**
 * Record a 10-minute window aggregate (call from pipeline / cron).
 */
export function recordRollingWindow(metrics: {
  first_command_non_dead_end?: number
  template_failure_rate?: number
  circuit_open_rate?: number
  routeExecutionPlan_throw_rate?: number
  p95_latency_ms?: number
}): void {
  addPoint(metrics)
}

/**
 * Get current rolling window metrics (last 10 minutes).
 */
export function getRollingSnapshot(now = Date.now()): AnomalySnapshot {
  pruneOld(now, WINDOW_MS)
  const points = rolling.filter((p) => p.ts >= now - WINDOW_MS)
  const sample_count = points.length
  const non_dead_end = avg(points.map((p) => p.first_command_non_dead_end ?? 0).filter(Boolean)) || 0
  const template_failure_rate = avg(points.map((p) => p.template_failure_rate ?? 0).filter(Boolean)) || 0
  const circuit_open_rate = avg(points.map((p) => p.circuit_open_rate ?? 0).filter(Boolean)) || 0
  const throw_rate = avg(points.map((p) => p.routeExecutionPlan_throw_rate ?? 0).filter(Boolean)) || 0
  const latencies = points.map((p) => p.p95_latency_ms ?? 0).filter(Boolean)
  const p95_latency_ms = latencies.length ? p95(latencies) : 0

  return {
    non_dead_end,
    template_failure_rate,
    circuit_open_rate,
    throw_rate,
    p95_latency_ms,
    sample_count,
    in_window: sample_count > 0,
  }
}

export function isAnomaly(snap: AnomalySnapshot): boolean {
  if (snap.non_dead_end > 0 && snap.non_dead_end < THRESHOLDS.non_dead_end_min) return true
  if (snap.template_failure_rate > THRESHOLDS.template_failure_max) return true
  if (snap.circuit_open_rate > THRESHOLDS.circuit_open_max) return true
  if (snap.throw_rate > THRESHOLDS.throw_rate_max) return true
  if (snap.p95_latency_ms > THRESHOLDS.p95_latency_max_ms) return true
  return false
}

let lastThrottleTs = 0
let lastRollbackTs = 0
let firstAnomalyTs: number | null = null
let lastStableTs: number | null = null

/**
 * Run auto-throttle: if anomaly, reduce exposure by 50% (min 1%), log.
 */
export function runAutoThrottle(): { throttled: boolean; reason?: string } {
  if (typeof process !== 'undefined' && process.env?.V13_INFLUENCER_MODE === 'true') return { throttled: false }
  const snap = getRollingSnapshot()
  if (!snap.in_window) return { throttled: false }

  if (!isAnomaly(snap)) {
    firstAnomalyTs = null
    lastStableTs = Date.now()
    return { throttled: false }
  }

  if (firstAnomalyTs === null) firstAnomalyTs = Date.now()

  const now = Date.now()
  const exposure = getV12_3ExposureLevel()
  const next = Math.max(1, Math.floor(exposure * 0.5))
  if (next < exposure && now - lastThrottleTs > 60_000) {
    setV12_3ExposureLevel(next)
    lastThrottleTs = now
    const reason = `non_dead_end=${snap.non_dead_end} template_failure=${snap.template_failure_rate} circuit=${snap.circuit_open_rate} throw=${snap.throw_rate} p95=${snap.p95_latency_ms}ms`
    if (typeof process !== 'undefined' && process.env?.NODE_ENV !== 'test') {
      console.warn('[V12_4] Auto-throttle:', reason, 'exposure', exposure, '->', next)
    }
    return { throttled: true, reason }
  }
  return { throttled: false }
}

/**
 * If anomaly persisted 30 minutes, set kill switch and log. Never expose publicly.
 */
export function runAutoRollback(): { rolledBack: boolean; reason?: string } {
  const snap = getRollingSnapshot()
  if (!snap.in_window || !isAnomaly(snap)) {
    firstAnomalyTs = null
    return { rolledBack: false }
  }
  const now = Date.now()
  if (firstAnomalyTs === null) firstAnomalyTs = now
  if (now - firstAnomalyTs < ANOMALY_PERSIST_MS) return { rolledBack: false }

  if (now - lastRollbackTs < ANOMALY_PERSIST_MS) return { rolledBack: false }

  lastRollbackTs = now
  setV12_3KillSwitchOverride(true)
  const reason = 'Anomaly persisted 30 minutes; auto-rollback'
  if (typeof process !== 'undefined' && process.env?.NODE_ENV !== 'test') {
    console.warn('[V12_4] Auto-rollback:', reason)
  }
  return { rolledBack: true, reason }
}

/**
 * If metrics stable 24 hours, increase exposure by +10%, max 100%.
 * Does not expand if shadow divergence > 15%.
 */
export function runSoftExpansion(): { expanded: boolean; newLevel?: number } {
  if (shouldBlockExpansionDueToShadow()) return { expanded: false }

  const snap = getRollingSnapshot()
  if (!snap.in_window || isAnomaly(snap)) {
    lastStableTs = null
    return { expanded: false }
  }

  const now = Date.now()
  if (lastStableTs === null) lastStableTs = now
  if (now - lastStableTs < STABLE_EXPANSION_MS) return { expanded: false }

  const exposure = getV12_3ExposureLevel()
  if (exposure >= 100) return { expanded: false }
  const next = Math.min(100, exposure + 10)
  setV12_3ExposureLevel(next)
  lastStableTs = now
  if (typeof process !== 'undefined' && process.env?.NODE_ENV !== 'test') {
    console.warn('[V12_4] Soft expansion:', exposure, '->', next)
  }
  return { expanded: true, newLevel: next }
}

/** For health dashboard: last time throttle/rollback/expansion ran. */
export function getLastAutoAdjustmentTimestamp(): number | null {
  const t = Math.max(lastThrottleTs, lastRollbackTs)
  return t > 0 ? t : null
}

export function getAnomalyStatus(): 'ok' | 'anomaly' | 'throttled' | 'rolled_back' {
  if (isV12_3KillSwitchActive()) return 'rolled_back'
  const snap = getRollingSnapshot()
  if (!snap.in_window) return 'ok'
  if (isAnomaly(snap)) return 'anomaly'
  return 'ok'
}
