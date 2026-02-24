/**
 * ExecutionOS v3.5 — Surface observer engine. Read-only. Suggests via Approval Inbox only. No execution.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createHash } from 'crypto'
import { createApprovalRequest } from '@/lib/operator/approvals'
import { computeSubjectHash } from '@/lib/coordination/subject-hash'
import { recordFeedEvent } from '@/lib/execution/feed-writer'
import {
  buildObligationSignals,
  computeAnomalyScore,
  type ObligationSignals,
} from '@/lib/surface/obligation-detector'

const ANOMALY_THRESHOLD = 1
const STABILIZED_FEED_COOLDOWN_MS = 24 * 60 * 60 * 1000
const SUGGESTION_COOLDOWN_MS = 24 * 60 * 60 * 1000
const OBSERVER_TYPES = [
  'stripe_dashboard',
  'support_queue',
  'repo_health',
  'inbox_monitor',
  'browser_pattern',
  'generic_connector',
] as const
type ObserverType = (typeof OBSERVER_TYPES)[number]

function stateSnapshotHash(snapshot: Record<string, unknown>): string {
  return createHash('sha256').update(JSON.stringify(snapshot)).digest('hex').slice(0, 32)
}

/**
 * Run surface observers for one org. Fire-and-forget safe. Never executes; only creates approvals.
 */
export async function runSurfaceObserversForOrg(supabase: SupabaseClient, orgId: string): Promise<void> {
  const now = new Date().toISOString()

  const { data: connections } = await supabase
    .from('org_connections')
    .select('system_name')
    .eq('organization_id', orgId)
    .eq('status', 'active')

  const connectedSystems = new Set((connections ?? []).map((r) => (r as { system_name: string }).system_name))

  const { data: goals } = await supabase
    .from('operator_goals')
    .select('goal_type')
    .eq('organization_id', orgId)
    .eq('active', true)
  const activeGoalTypes = new Set((goals ?? []).map((g) => (g as { goal_type: string }).goal_type))

  for (const observerType of OBSERVER_TYPES) {
    const mapped = mapObserverTypeToSystem(observerType)
    if (mapped && !connectedSystems.has(mapped)) continue

    const snapshot = await fetchMinimalSnapshot(supabase, orgId, observerType, connectedSystems, activeGoalTypes)
    const signals = buildObligationSignals(snapshot)
    const anomalyScore = computeAnomalyScore(signals)

    const snapshotHash = stateSnapshotHash(snapshot as Record<string, unknown>)
    const subjectFingerprint = `observer:${observerType}:${orgId}`
    const subjectHash = computeSubjectHash('observer', subjectFingerprint)

    const { data: row } = await supabase
      .from('operator_surface_observers')
      .select('id, anomaly_score, suggestion_generated, last_anomaly_at, last_stabilized_feed_at, last_suggestion_created_at')
      .eq('organization_id', orgId)
      .eq('observer_type', observerType)
      .maybeSingle()

    const prevAnomaly = (row as { anomaly_score?: number } | null)?.anomaly_score ?? null
    const lastAnomalyAt = anomalyScore >= ANOMALY_THRESHOLD ? now : (row as { last_anomaly_at?: string } | null)?.last_anomaly_at ?? null

    if (row) {
      const updatePayload: Record<string, unknown> = {
        subject_hash: subjectHash,
        state_snapshot_hash: snapshotHash,
        anomaly_score: anomalyScore,
        last_checked_at: now,
        last_anomaly_at: lastAnomalyAt,
        updated_at: now,
      }
      if (anomalyScore === 0 && prevAnomaly != null && prevAnomaly >= ANOMALY_THRESHOLD) {
        const lastStabilized = (row as { last_stabilized_feed_at?: string } | null)?.last_stabilized_feed_at
        if (!lastStabilized || Date.now() - new Date(lastStabilized).getTime() > STABILIZED_FEED_COOLDOWN_MS) {
          updatePayload.last_stabilized_feed_at = now
          recordFeedEvent(supabase, {
            organizationId: orgId,
            sourceType: 'runtime',
            humanSummary: 'Process stabilized.',
            status: 'info',
          }).catch(() => {})
        }
      }
      await supabase
        .from('operator_surface_observers')
        .update(updatePayload)
        .eq('id', (row as { id: string }).id)
    } else {
      await supabase.from('operator_surface_observers').insert({
        organization_id: orgId,
        observer_type: observerType,
        subject_hash: subjectHash,
        state_snapshot_hash: snapshotHash,
        anomaly_score: anomalyScore,
        last_checked_at: now,
        last_anomaly_at: anomalyScore >= ANOMALY_THRESHOLD ? now : null,
        suggestion_generated: false,
        updated_at: now,
      })
    }

    const currentRow = row
      ? { ...row, anomaly_score: anomalyScore, suggestion_generated: (row as { suggestion_generated: boolean }).suggestion_generated }
      : { anomaly_score: anomalyScore, suggestion_generated: false }

    if ((currentRow as { anomaly_score: number }).anomaly_score >= ANOMALY_THRESHOLD) {
      if (observerType === 'browser_pattern') {
        const { data: pendingSkills } = await supabase
          .from('skill_suggestions')
          .select('subject_hash, subject_type, subject_fingerprint')
          .eq('organization_id', orgId)
          .eq('status', 'pending')
        for (const skill of pendingSkills ?? []) {
          const sh = (skill as { subject_hash: string }).subject_hash
          const { data: existing } = await supabase
            .from('intents')
            .select('id')
            .eq('organization_id', orgId)
            .eq('subject_hash', sh)
            .eq('active', true)
            .limit(1)
            .maybeSingle()
          if (existing) continue
          const skillSubjectHash = computeSubjectHash('skill', sh)
          const { requested_action_family, reason_statement, explanation } = suggestionPayloadForObserver(
            observerType,
            signals,
            skill as { subject_hash: string; subject_type: string; subject_fingerprint: string }
          )
          await createApprovalRequest(supabase, {
            organization_id: orgId,
            intent_id: null,
            subject_type: 'observer',
            subject_fingerprint: (skill as { subject_fingerprint: string }).subject_fingerprint || sh,
            subject_hash: skillSubjectHash,
            approval_type: 'suggest_goal',
            requested_action_family,
            reason_code: 'unmanaged_process',
            reason_statement,
            explanation,
          }).catch(() => {})
        }
      } else {
        const lastSuggestionAt = (row as { last_suggestion_created_at?: string } | null)?.last_suggestion_created_at
        const withinCooldown = lastSuggestionAt && (Date.now() - new Date(lastSuggestionAt).getTime() < SUGGESTION_COOLDOWN_MS)
        if (!(currentRow as { suggestion_generated: boolean }).suggestion_generated && !withinCooldown) {
          const { requested_action_family, reason_statement, explanation } = suggestionPayloadForObserver(
            observerType,
            signals
          )
          await createApprovalRequest(supabase, {
            organization_id: orgId,
            intent_id: null,
            subject_type: 'observer',
            subject_fingerprint: subjectFingerprint,
            subject_hash: subjectHash,
            approval_type: 'suggest_goal',
            requested_action_family,
            reason_code: 'unmanaged_process',
            reason_statement,
            explanation,
          }).catch(() => {})

          await supabase
            .from('operator_surface_observers')
            .update({ suggestion_generated: true, last_suggestion_created_at: now, updated_at: now })
            .eq('organization_id', orgId)
            .eq('observer_type', observerType)
        }
      }
    }
  }
}

function mapObserverTypeToSystem(t: ObserverType): string | null {
  switch (t) {
    case 'stripe_dashboard':
      return 'stripe'
    case 'support_queue':
      return 'zendesk'
    case 'repo_health':
      return 'jira'
    case 'inbox_monitor':
      return 'google'
    case 'browser_pattern':
    case 'generic_connector':
      return null
    default:
      return null
  }
}

async function fetchMinimalSnapshot(
  supabase: SupabaseClient,
  orgId: string,
  observerType: ObserverType,
  connectedSystems: Set<string>,
  activeGoalTypes: Set<string>
): Promise<Record<string, unknown>> {
  const now = new Date().toISOString()
  const base: Record<string, unknown> = {
    unresolved_threshold: 5,
    last_state_at: now,
  }

  switch (observerType) {
    case 'stripe_dashboard':
      if (connectedSystems.has('stripe') && !activeGoalTypes.has('billing_access')) {
        base.unresolved_count = 1
        base.unresolved_threshold = 0
      }
      return base
    case 'support_queue':
      if (connectedSystems.has('zendesk') && !activeGoalTypes.has('support_resolution')) {
        base.ticket_open_hours = 25
      }
      return base
    case 'repo_health':
      if (connectedSystems.has('jira') && !activeGoalTypes.has('deployment_health')) {
        base.deployment_failed = true
        base.deployment_retry_at = null
      }
      return base
    case 'inbox_monitor':
      return base
    case 'browser_pattern': {
      const { data: pending } = await supabase
        .from('skill_suggestions')
        .select('subject_hash, subject_type, subject_fingerprint')
        .eq('organization_id', orgId)
        .eq('status', 'pending')
      const hasPending = (pending ?? []).length > 0
      if (hasPending) {
        base.high_value_at = now
        base.followup_at = null
      }
      return base
    }
    default:
      return base
  }
}

function suggestionPayloadForObserver(
  observerType: ObserverType,
  _signals: ObligationSignals,
  skillRow?: { subject_hash: string; subject_type: string; subject_fingerprint: string }
): {
  requested_action_family: string
  reason_statement: string
  explanation: Record<string, string>
} {
  const explanation: Record<string, string> = {
    what: 'This process appears unmanaged.',
    why: 'Risk of inconsistency.',
    next: 'Allow operator to maintain.',
    responsibility: 'User',
  }
  switch (observerType) {
    case 'stripe_dashboard':
      return {
        requested_action_family: 'suggest_billing_goal',
        reason_statement: 'This process appears unmanaged.',
        explanation: { ...explanation, what: 'Billing and access appear inconsistent.' },
      }
    case 'support_queue':
      return {
        requested_action_family: 'suggest_support_goal',
        reason_statement: 'This process appears unmanaged.',
        explanation: { ...explanation, what: 'Support tickets are aging.' },
      }
    case 'repo_health':
      return {
        requested_action_family: 'suggest_repo_goal',
        reason_statement: 'This process appears unmanaged.',
        explanation: { ...explanation, what: 'Deployments need attention.' },
      }
    case 'inbox_monitor':
      return {
        requested_action_family: 'suggest_reconciliation_goal',
        reason_statement: 'This process appears unmanaged.',
        explanation,
      }
    case 'browser_pattern':
      return {
        requested_action_family: 'suggest_skill_goal',
        reason_statement: 'Handle this automatically next time?',
        explanation: skillRow
          ? { ...explanation, what: 'Repeated action detected.', next: 'Allow operator to maintain.', subject_hash: skillRow.subject_hash, subject_fingerprint: skillRow.subject_fingerprint, subject_type: skillRow.subject_type }
          : { ...explanation, what: 'Repeated action detected.', next: 'Allow operator to maintain.' },
      }
    default:
      return {
        requested_action_family: 'suggest_reconciliation_goal',
        reason_statement: 'This process appears unmanaged.',
        explanation,
      }
  }
}
