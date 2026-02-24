/**
 * TRUTH SHADOW SERVICE — Passive Observation Endpoint
 * 
 * GET /api/shadow?target=<domain>
 * 
 * Read-only observation that compares local observed state vs provider/public signals.
 * Detects divergences without requiring credentials.
 */

import { NextRequest, NextResponse } from 'next/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export interface DriftReport {
  target: string
  observed_at: string
  divergences: Array<{
    subject_type: string
    subject_fingerprint: string
    local_state: string
    public_signal: string
    divergence_type: 'state_mismatch' | 'timing_drift' | 'missing_state' | 'extra_state'
    confidence: number
    evidence: string[]
  }>
  summary: {
    total_divergences: number
    high_confidence_divergences: number
    estimated_disputes_prevented: number
    estimated_reconciliation_savings_hours: number
  }
}

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const target = searchParams.get('target')

    if (!target) {
      return NextResponse.json(
        { error: 'Missing target parameter' },
        { status: 400 }
      )
    }

    // Validate target is a valid domain
    if (!isValidDomain(target)) {
      return NextResponse.json(
        { error: 'Invalid target domain' },
        { status: 400 }
      )
    }

    // Perform passive observation (read-only)
    const driftReport = await observeDrift(target)

    // Generate Report UI JSON if requested
    const format = searchParams.get('format')
    if (format === 'ui') {
      const { generateDriftReportUI } = await import('@/lib/standard/report-ui')
      const reportUI = generateDriftReportUI(driftReport)
      return NextResponse.json(reportUI)
    }

    return NextResponse.json(driftReport)
  } catch (e) {
    console.error('[Shadow] Failed:', e)
    return NextResponse.json(
      { error: 'Failed to generate drift report', message: (e as Error).message },
      { status: 500 }
    )
  }
}

function isValidDomain(domain: string): boolean {
  // Basic domain validation
  const domainRegex = /^([a-z0-9]+(-[a-z0-9]+)*\.)+[a-z]{2,}$/i
  return domainRegex.test(domain)
}

async function observeDrift(target: string): Promise<DriftReport> {
  // Read-only observation: fetch public signals
  const publicSignals = await fetchPublicSignals(target)

  // Compare with local observed state (from logs, if available)
  const localState = await fetchLocalObservedState(target)

  // Detect divergences
  const divergences = detectDivergences(localState, publicSignals)

  // Calculate summary
  const highConfidenceDivergences = divergences.filter((d) => d.confidence > 0.7).length
  const estimatedDisputesPrevented = Math.floor(divergences.length * 0.3) // 30% of divergences cause disputes
  const estimatedReconciliationSavings = divergences.length * 0.5 // 0.5 hours per divergence

  return {
    target,
    observed_at: new Date().toISOString(),
    divergences,
    summary: {
      total_divergences: divergences.length,
      high_confidence_divergences: highConfidenceDivergences,
      estimated_disputes_prevented: estimatedDisputesPrevented,
      estimated_reconciliation_savings_hours: estimatedReconciliationSavings,
    },
  }
}

async function fetchPublicSignals(target: string): Promise<Array<{
  subject_type: string
  subject_fingerprint: string
  state: string
  timestamp: string
  source: string
}>> {
  // Read-only: fetch from public APIs, status pages, etc.
  // This is a placeholder - in production, would fetch from actual public signals
  const signals: Array<{
    subject_type: string
    subject_fingerprint: string
    state: string
    timestamp: string
    source: string
  }> = []

  try {
    // Example: Check status page
    const statusPageUrl = `https://${target}/status`
    try {
      const response = await fetch(statusPageUrl, { method: 'HEAD' })
      if (response.ok) {
        signals.push({
          subject_type: 'system',
          subject_fingerprint: target,
          state: 'operational',
          timestamp: new Date().toISOString(),
          source: 'status_page',
        })
      }
    } catch (e) {
      // Ignore errors - read-only observation
    }

    // Example: Check public API endpoints (if available)
    // This would be customized per target domain
  } catch (e) {
    // Ignore errors - read-only observation
  }

  return signals
}

async function fetchLocalObservedState(target: string): Promise<Array<{
  subject_type: string
  subject_fingerprint: string
  state: string
  timestamp: string
  source: string
}>> {
  // Read-only: fetch from local logs, database (if accessible)
  // This is a placeholder - in production, would read from actual local state
  const localState: Array<{
    subject_type: string
    subject_fingerprint: string
    state: string
    timestamp: string
    source: string
  }> = []

  // In a real implementation, this would:
  // 1. Read from application logs
  // 2. Query local database (read-only)
  // 3. Parse state transitions
  // 4. Extract subject states

  return localState
}

function detectDivergences(
  localState: Array<{
    subject_type: string
    subject_fingerprint: string
    state: string
    timestamp: string
    source: string
  }>,
  publicSignals: Array<{
    subject_type: string
    subject_fingerprint: string
    state: string
    timestamp: string
    source: string
  }>
): DriftReport['divergences'] {
  const divergences: DriftReport['divergences'] = []

  // Create maps for comparison
  const localMap = new Map<string, typeof localState[0]>()
  for (const state of localState) {
    const key = `${state.subject_type}:${state.subject_fingerprint}`
    localMap.set(key, state)
  }

  const publicMap = new Map<string, typeof publicSignals[0]>()
  for (const signal of publicSignals) {
    const key = `${signal.subject_type}:${signal.subject_fingerprint}`
    publicMap.set(key, signal)
  }

  // Compare states
  for (const [key, local] of localMap.entries()) {
    const publicSignal = publicMap.get(key)

    if (!publicSignal) {
      // Local state exists but no public signal
      divergences.push({
        subject_type: local.subject_type,
        subject_fingerprint: local.subject_fingerprint,
        local_state: local.state,
        public_signal: 'unknown',
        divergence_type: 'missing_state',
        confidence: 0.5,
        evidence: [`Local state exists: ${local.state}`, 'No public signal found'],
      })
    } else if (local.state !== publicSignal.state) {
      // State mismatch
      divergences.push({
        subject_type: local.subject_type,
        subject_fingerprint: local.subject_fingerprint,
        local_state: local.state,
        public_signal: publicSignal.state,
        divergence_type: 'state_mismatch',
        confidence: 0.8,
        evidence: [
          `Local: ${local.state} (${local.timestamp})`,
          `Public: ${publicSignal.state} (${publicSignal.timestamp})`,
          `Source: ${publicSignal.source}`,
        ],
      })
    }
  }

  // Check for extra states (public signal exists but no local state)
  for (const [key, publicSignal] of publicMap.entries()) {
    if (!localMap.has(key)) {
      divergences.push({
        subject_type: publicSignal.subject_type,
        subject_fingerprint: publicSignal.subject_fingerprint,
        local_state: 'unknown',
        public_signal: publicSignal.state,
        divergence_type: 'extra_state',
        confidence: 0.6,
        evidence: [`Public signal: ${publicSignal.state}`, 'No local state found'],
      })
    }
  }

  return divergences
}
