/**
 * V12.4 — Production Chaos Shadow Mode
 * While exposure < 100%, mirror 10% of non-exposed org commands into shadow simulation.
 * Do NOT execute shadow. Compare routing decisions; log divergence rate.
 * If divergence > 15%, do not increase exposure (checked by soft expansion).
 */

import { getV12_3ExposureLevel } from '@/lib/v12_4/feature-flags'

const SHADOW_SAMPLE_RATE = 0.1
const DIVERGENCE_BLOCK_THRESHOLD = 0.15
const MAX_SAMPLES = 500

interface ShadowSample {
  ts: number
  v12_3_would_auto_select: boolean
  v12_2_decision: 'picker'
}

const shadowSamples: ShadowSample[] = []

/** Reset samples (test only). */
export function clearShadowSamplesForTesting(): void {
  shadowSamples.length = 0
}

/**
 * Record a shadow comparison: V12.3 would have auto-selected (true) vs V12.2 shows picker.
 * Call only when org is NOT in V12.3 and we're mirroring (10% of commands).
 */
export function recordShadowDecision(v12_3_would_auto_select: boolean): void {
  if (getV12_3ExposureLevel() >= 100) return
  shadowSamples.push({
    ts: Date.now(),
    v12_3_would_auto_select,
    v12_2_decision: 'picker',
  })
  if (shadowSamples.length > MAX_SAMPLES) shadowSamples.shift()
}

/**
 * Whether to run shadow for this request (10% of non-exposed traffic).
 * Stable per-request: use deterministic hash of orgId + timestamp bucket to avoid bias.
 */
export function shouldRunShadow(orgId: string): boolean {
  if (getV12_3ExposureLevel() >= 100) return false
  const bucket = Math.floor(Date.now() / 60000) % 100
  const hash = simpleHash(orgId + String(bucket))
  return (hash % 100) < 10
}

function simpleHash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) {
    h = (h << 5) - h + s.charCodeAt(i)
    h |= 0
  }
  return Math.abs(h)
}

/**
 * Divergence rate: % of shadow samples where V12.3 would have auto-selected (vs V12.2 picker).
 * If > 15%, soft expansion should not increase exposure.
 */
export function getShadowDivergenceRate(withinMs = 24 * 60 * 60 * 1000): number {
  const cutoff = Date.now() - withinMs
  const recent = shadowSamples.filter((s) => s.ts >= cutoff)
  if (recent.length === 0) return 0
  const autoSelects = recent.filter((s) => s.v12_3_would_auto_select).length
  return autoSelects / recent.length
}

export function shouldBlockExpansionDueToShadow(): boolean {
  return getShadowDivergenceRate() > DIVERGENCE_BLOCK_THRESHOLD
}
