/**
 * AUTONOMOUS OPERATOR CORE — LAYER 1: MFA HANDLING (ChallengeResolver)
 * If resolvable automatically → solve; if human input required → request minimal input then resume.
 * Never abort execution due to MFA.
 */

import { createClient } from '@/lib/supabase/server'
import type { ChallengeType } from './types'

export type ChallengeStatus = 'pending' | 'resolving' | 'resolved' | 'human_input_required' | 'failed'

export interface ChallengeState {
  id: string
  runId: string
  challengeType: ChallengeType
  status: ChallengeStatus
  minimalInputHint?: string
  resolvedAt?: Date
  createdAt: Date
  updatedAt: Date
}

export interface ResolveResult {
  resolved: boolean
  humanInputRequired: boolean
  minimalInputHint?: string
  nextStep: 'resume' | 'wait_for_input' | 'retry'
}

/**
 * Create or get challenge state for a run
 */
export async function getOrCreateChallenge(
  runId: string,
  challengeType: ChallengeType,
  minimalInputHint?: string
): Promise<ChallengeState> {
  const supabase = await createClient()
  const { data: existing } = await supabase
    .from('challenge_resolver_state')
    .select('*')
    .eq('run_id', runId)
    .eq('challenge_type', challengeType)
    .in('status', ['pending', 'resolving', 'human_input_required'])
    .order('created_at', { ascending: false })
    .limit(1)
    .single()

  if (existing) return mapChallenge(existing)

  const { data: created } = await supabase
    .from('challenge_resolver_state')
    .insert({
      run_id: runId,
      challenge_type: challengeType,
      status: 'pending',
      minimal_input_hint: minimalInputHint,
    })
    .select()
    .single()
  if (!created) throw new Error('Failed to create challenge state')
  return mapChallenge(created)
}

/**
 * Resolve challenge: automatic vs human input
 */
export function resolveChallenge(
  challengeType: ChallengeType,
  options: { hasAutomaticPath: boolean; humanInputProvided?: string }
): ResolveResult {
  const { hasAutomaticPath, humanInputProvided } = options

  if (challengeType === 'email_code' || challengeType === 'sms_otp') {
    if (humanInputProvided) return { resolved: true, humanInputRequired: false, nextStep: 'resume' }
    return {
      resolved: false,
      humanInputRequired: true,
      minimalInputHint: 'Enter the code sent to your email or phone',
      nextStep: 'wait_for_input',
    }
  }

  if (challengeType === 'authenticator') {
    if (humanInputProvided) return { resolved: true, humanInputRequired: false, nextStep: 'resume' }
    return {
      resolved: false,
      humanInputRequired: true,
      minimalInputHint: 'Enter authenticator code',
      nextStep: 'wait_for_input',
    }
  }

  if (challengeType === 'confirmation_prompt' || challengeType === 'unusual_activity') {
    if (humanInputProvided !== undefined) return { resolved: true, humanInputRequired: false, nextStep: 'resume' }
    return {
      resolved: false,
      humanInputRequired: true,
      minimalInputHint: 'Confirm it was you or complete the prompt',
      nextStep: 'wait_for_input',
    }
  }

  if (challengeType === 'captcha') {
    if (hasAutomaticPath) return { resolved: true, humanInputRequired: false, nextStep: 'resume' }
    return {
      resolved: false,
      humanInputRequired: true,
      minimalInputHint: 'Complete the captcha',
      nextStep: 'wait_for_input',
    }
  }

  return {
    resolved: false,
    humanInputRequired: true,
    minimalInputHint: 'Complete the requested verification',
    nextStep: 'wait_for_input',
  }
}

/**
 * Mark challenge resolved and allow pipeline to resume
 */
export async function markChallengeResolved(challengeId: string): Promise<void> {
  const supabase = await createClient()
  await supabase
    .from('challenge_resolver_state')
    .update({ status: 'resolved', resolved_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', challengeId)
}

/**
 * Mark human input required so UI can prompt
 */
export async function markHumanInputRequired(
  challengeId: string,
  minimalInputHint: string
): Promise<void> {
  const supabase = await createClient()
  await supabase
    .from('challenge_resolver_state')
    .update({
      status: 'human_input_required',
      minimal_input_hint: minimalInputHint,
      updated_at: new Date().toISOString(),
    })
    .eq('id', challengeId)
}

function mapChallenge(row: any): ChallengeState {
  return {
    id: row.id,
    runId: row.run_id,
    challengeType: row.challenge_type,
    status: row.status,
    minimalInputHint: row.minimal_input_hint,
    resolvedAt: row.resolved_at ? new Date(row.resolved_at) : undefined,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}
