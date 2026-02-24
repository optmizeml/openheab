/**
 * CODC — Conflict and confirmation learning
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { computeSubjectHash, computeOrgIdHash } from './subject-hash'
import type { CoordinationLevel } from './cross-org-types'

/**
 * Record conflict between organizations on a subject.
 */
export async function recordCrossOrgConflict(
  supabase: SupabaseClient,
  organizationId: string,
  subjectType: string,
  subjectFingerprint: string
): Promise<void> {
  const subjectHash = computeSubjectHash(subjectType, subjectFingerprint)
  const orgIdHash = computeOrgIdHash(organizationId)
  const now = new Date().toISOString()

  // Ensure subject exists and increment conflict count
  const { data: existing } = await supabase
    .from('cross_org_subjects')
    .select('recent_conflict_count, org_count, first_seen_at')
    .eq('subject_hash', subjectHash)
    .maybeSingle()

  const { data: allParticipants } = await supabase
    .from('cross_org_participants')
    .select('organization_id_hash')
    .eq('subject_hash', subjectHash)
  const uniqueOrgCount = new Set(allParticipants?.map((p) => p.organization_id_hash) ?? []).size + 1

  const newConflictCount = (existing?.recent_conflict_count ?? 0) + 1

  await supabase
    .from('cross_org_subjects')
    .upsert(
      {
        subject_hash: subjectHash,
        first_seen_at: existing?.first_seen_at ?? now,
        last_activity_at: now,
        recent_conflict_count: newConflictCount,
        org_count: Math.max(existing?.org_count ?? 1, uniqueOrgCount),
        updated_at: now,
      },
      { onConflict: 'subject_hash' }
    )

  // Upsert participant with conflict timestamp
  await supabase
    .from('cross_org_participants')
    .upsert(
      {
        subject_hash: subjectHash,
        organization_id_hash: orgIdHash,
        last_conflict_at: now,
        confidence_score: 0.3, // Decrease confidence
        updated_at: now,
      },
      { onConflict: 'subject_hash,organization_id_hash' }
    )

  // Update coordination level if needed
  await updateCoordinationLevel(supabase, subjectHash)

  // AOR: record conflict for role learning (default action family)
  const { recordConflict } = await import('./role-learning')
  const { getActionFamily } = await import('./action-family')
  await recordConflict(supabase, subjectHash, orgIdHash, getActionFamily('update_state')).catch(() => {})

  // OLT: record conflict for operational reliance (safeguards may reset level to verify)
  const { recordConflict: recordOltConflict } = await import('@/lib/reliance/engine')
  await recordOltConflict(supabase, subjectHash).catch(() => {})
}

/**
 * Record confirmation (agreement) between organizations.
 */
export async function recordCrossOrgConfirmation(
  supabase: SupabaseClient,
  organizationId: string,
  subjectType: string,
  subjectFingerprint: string,
  behaviorMode: 'observe' | 'assist' | 'rely' | 'delegate'
): Promise<void> {
  const subjectHash = computeSubjectHash(subjectType, subjectFingerprint)
  const orgIdHash = computeOrgIdHash(organizationId)
  const now = new Date().toISOString()

  // Ensure subject exists and get current counts
  const { data: existing } = await supabase
    .from('cross_org_subjects')
    .select('recent_confirmation_count, org_count, first_seen_at')
    .eq('subject_hash', subjectHash)
    .maybeSingle()

  // Count unique participants
  const { data: allParticipants } = await supabase
    .from('cross_org_participants')
    .select('organization_id_hash')
    .eq('subject_hash', subjectHash)
  const uniqueOrgCount = new Set(allParticipants?.map((p) => p.organization_id_hash) ?? []).size + 1 // +1 for current org

  const newConfirmationCount = (existing?.recent_confirmation_count ?? 0) + 1
  const orgCount = Math.max(existing?.org_count ?? 1, uniqueOrgCount)

  await supabase
    .from('cross_org_subjects')
    .upsert(
      {
        subject_hash: subjectHash,
        first_seen_at: existing?.first_seen_at ?? now,
        last_activity_at: now,
        recent_confirmation_count: newConfirmationCount,
        org_count: orgCount,
        updated_at: now,
      },
      { onConflict: 'subject_hash' }
    )

  // Upsert participant with confirmation timestamp
  await supabase
    .from('cross_org_participants')
    .upsert(
      {
        subject_hash: subjectHash,
        organization_id_hash: orgIdHash,
        behavior_mode_snapshot: behaviorMode,
        last_confirmation_at: now,
        confidence_score: 0.8, // Increase confidence
        updated_at: now,
      },
      { onConflict: 'subject_hash,organization_id_hash' }
    )

  // Update coordination level
  await updateCoordinationLevel(supabase, subjectHash)
}

/**
 * Update coordination level based on participants and confirmations.
 */
async function updateCoordinationLevel(supabase: SupabaseClient, subjectHash: string): Promise<void> {
  const { data: subject } = await supabase
    .from('cross_org_subjects')
    .select('org_count, recent_confirmation_count')
    .eq('subject_hash', subjectHash)
    .maybeSingle()

  if (!subject) return

  const { data: participants } = await supabase
    .from('cross_org_participants')
    .select('behavior_mode_snapshot')
    .eq('subject_hash', subjectHash)

  const participantCount = participants?.length ?? 0
  const orgCount = Math.max(subject.org_count ?? 1, participantCount)
  const confirmations = subject.recent_confirmation_count ?? 0

  let level: CoordinationLevel = 'isolated'
  if (orgCount >= 2) {
    if (confirmations >= MIN_CONFIRMATIONS_FOR_SYNCHRONIZED) {
      const delegateCount = participants?.filter((p) => p.behavior_mode_snapshot === 'delegate').length ?? 0
      if (delegateCount >= 2) {
        level = 'synchronized'
      } else {
        level = 'aligned'
      }
    } else if (confirmations >= MIN_CONFIRMATIONS_FOR_ALIGNED) {
      level = 'aligned'
    } else {
      level = 'observed'
    }
  }

  await supabase
    .from('cross_org_subjects')
    .update({
      coordination_level: level,
      org_count: orgCount,
      updated_at: new Date().toISOString(),
    })
    .eq('subject_hash', subjectHash)
}

const MIN_CONFIRMATIONS_FOR_ALIGNED = 2
const MIN_CONFIRMATIONS_FOR_SYNCHRONIZED = 5
