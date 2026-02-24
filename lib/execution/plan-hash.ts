/**
 * PLAN HASH — Deterministic hash for execution plans (reproducibility)
 */

import { createHash } from 'crypto'

export interface PlanHashInput {
  subjectType: string
  subjectFingerprint: string
  desiredState?: string | null
  scopes?: { allowedActionKeys?: string[]; allowedPlanes?: string[] } | null
  guardianMode?: string | null
}

/**
 * Compute deterministic plan hash
 */
export function computePlanHash(input: PlanHashInput): string {
  const payload = JSON.stringify({
    subject_type: input.subjectType,
    subject_fingerprint: input.subjectFingerprint,
    desired_state: input.desiredState || null,
    allowed_action_keys: (input.scopes?.allowedActionKeys || []).sort(),
    allowed_planes: (input.scopes?.allowedPlanes || []).sort(),
    guardian_mode: input.guardianMode || 'normal',
  })
  
  return createHash('sha256').update(payload).digest('hex').slice(0, 32)
}
