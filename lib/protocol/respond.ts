/**
 * PROTOCOL RESPONSE HELPER — ExecutionOS Protocol Compliance
 *
 * Ensures all API routes return OperationalState structures only.
 * No decision objects, no {success}, no {allowed} responses.
 *
 * TRUTH SOURCE: buildSyntheticState produces truth_source='synthetic' only;
 * it cannot produce canonical/firm/irreversible/must_rely/native states.
 */

import { NextResponse } from 'next/server'
import type { OperationalState } from '@/lib/standard/state-primitive'

/**
 * Build a synthetic OperationalState for transient/not_found/error responses.
 * Always: truth_source='synthetic', canonical=false, finality='soft', reliance='advisory', assumed=false.
 * Cannot produce irreversible, must_rely, or native authority — use real state builders from DB for truth.
 */
export function buildSyntheticState(params: {
  subject: { type: string; fingerprint: string }
  state: string
  effective_at?: string
  proof?: OperationalState['proof']
}): OperationalState {
  const now = new Date().toISOString()
  return {
    subject: params.subject,
    state: params.state,
    finality: 'soft',
    canonical: false,
    assumed: false,
    reliance: 'advisory',
    authority_stage: 'advisory',
    effective_at: params.effective_at ?? now,
    proof: params.proof ?? {},
    truth_source: 'synthetic',
  }
}

/**
 * @deprecated Use buildSyntheticState for synthetic state; use buildOperationalState (state-primitive) for DB-backed truth.
 */
export function buildState(params: {
  subject: { type: string; fingerprint: string }
  state: string
  finality?: 'soft' | 'firm' | 'irreversible'
  canonical?: boolean
  assumed?: boolean
  reliance?: 'advisory' | 'safe_to_rely' | 'must_rely'
  authority_stage?: 'advisory' | 'blocking' | 'native'
  effective_at?: string
  proof?: OperationalState['proof']
}): OperationalState {
  return buildSyntheticState({
    subject: params.subject,
    state: params.state,
    effective_at: params.effective_at,
    proof: params.proof,
  })
}

/**
 * Respond with OperationalState.
 * This is the ONLY allowed response shape for ExecutionOS protocol.
 */
export function respond(state: OperationalState, options?: { status?: number }): NextResponse {
  return NextResponse.json(state, { status: options?.status ?? 200 })
}

/**
 * Respond with array of OperationalState.
 */
export function respondArray(states: OperationalState[], options?: { status?: number }): NextResponse {
  return NextResponse.json(states, { status: options?.status ?? 200 })
}

/**
 * Respond with error as OperationalState conflict.
 * Prefer this over {error} responses when possible.
 */
export function respondConflict(params: {
  subject: { type: string; fingerprint: string }
  message: string
  effective_at?: string
}): NextResponse {
  const state: OperationalState = buildSyntheticState({
    subject: params.subject,
    state: 'conflict',
    effective_at: params.effective_at,
    proof: { chain_proof: { message: params.message } },
  })
  return NextResponse.json(state, { status: 409 })
}

/**
 * Respond with error as OperationalState degraded.
 * Use for system errors that don't represent conflicts.
 */
export function respondDegraded(params: {
  subject: { type: string; fingerprint: string }
  message: string
  effective_at?: string
}): NextResponse {
  const state: OperationalState = buildSyntheticState({
    subject: params.subject,
    state: 'degraded',
    effective_at: params.effective_at,
    proof: { chain_proof: { message: params.message } },
  })
  return NextResponse.json(state, { status: 503 })
}

/**
 * Respond with error (hard failure - only when OperationalState cannot be constructed).
 * This is the ONLY exception to OperationalState-only responses.
 */
export function respondError(
  error: string,
  status: number = 500
): NextResponse {
  // Hard failures are allowed to return {error} when OperationalState cannot be constructed
  // This should be rare - prefer respondConflict or respondDegraded
  return NextResponse.json({ error }, { status })
}
