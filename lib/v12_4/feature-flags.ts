/**
 * V12.4 — Controlled Production Rollout
 * Feature flag infra: exposure percent, stable hashing, kill switch.
 * Does not modify routeExecutionPlan, Guardian, budgets, or execution planes.
 */

import { createHash } from 'crypto'

const DEFAULT_EXPOSURE = 5
const BUCKET_COUNT = 100

function parseExposure(): number {
  const raw = process.env.V12_3_EXPOSURE_PERCENT
  if (raw === undefined || raw === '') return DEFAULT_EXPOSURE
  const n = parseInt(raw, 10)
  if (!Number.isFinite(n) || n < 0) return DEFAULT_EXPOSURE
  return Math.min(100, Math.max(0, n))
}

/** In-memory exposure (auto-throttle / soft expansion can change this). Env overrides on startup. */
let _currentExposure: number | null = null

function getExposureFromEnv(): number {
  return parseExposure()
}

/**
 * Current effective exposure percent (0–100).
 * Uses in-memory value if set (by anomaly throttle or soft expansion), else env V12_3_EXPOSURE_PERCENT.
 * V13: When V13_INFLUENCER_MODE=true, always 100.
 */
export function getV12_3ExposureLevel(): number {
  if (typeof process !== 'undefined' && process.env?.V13_INFLUENCER_MODE === 'true') return 100
  if (_currentExposure !== null) return Math.min(100, Math.max(0, _currentExposure))
  return getExposureFromEnv()
}

/**
 * Set exposure percent (used by anomaly throttle and soft expansion).
 * Does not persist across restarts; env V12_3_EXPOSURE_PERCENT is source of truth on startup.
 */
export function setV12_3ExposureLevel(percent: number): void {
  const clamped = Math.min(100, Math.max(0, percent))
  _currentExposure = clamped
}

/** Reset to env value (e.g. after manual override). */
export function resetV12_3ExposureToEnv(): void {
  _currentExposure = null
}

/** Stable bucket 0–99 from orgId (deterministic, no PII in output). */
export function getOrgBucket(orgId: string): number {
  const hash = createHash('sha256').update(orgId).digest('hex')
  const n = parseInt(hash.slice(0, 8), 16)
  return Math.abs(n) % BUCKET_COUNT
}

/** Global kill switch: if true, force V12.2 for everyone. */
export function isV12_3KillSwitchOn(): boolean {
  const v = process.env.V12_3_GLOBAL_KILL_SWITCH
  if (v === undefined || v === '') return false
  return v.toLowerCase() === 'true' || v === '1'
}

/** In-memory kill switch (auto-rollback sets this). Env takes precedence on first check. */
let _killSwitchOverridden: boolean | null = null

export function setV12_3KillSwitchOverride(on: boolean | null): void {
  _killSwitchOverridden = on
}

export function isV12_3KillSwitchActive(): boolean {
  if (_killSwitchOverridden !== null) return _killSwitchOverridden
  return isV12_3KillSwitchOn()
}

/**
 * True if this org is in the V12.3 rollout (exposure percent + bucket).
 * Kill switch on → false for all.
 */
export function isUserInV12_3(orgId: string): boolean {
  if (isV12_3KillSwitchActive()) return false
  const level = getV12_3ExposureLevel()
  if (level <= 0) return false
  if (level >= 100) return true
  const bucket = getOrgBucket(orgId)
  return bucket < level
}
