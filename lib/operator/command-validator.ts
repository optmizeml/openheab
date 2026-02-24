/**
 * ExecutionOS V5 — Responsibility & safety validator. Hard gates only. No execution.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { CommandProposal } from '@/lib/agent/proposal-types'
import type { PlanEngineOutput } from '@/lib/execution/plan/plan-engine'
import type { OperationalState } from '@/lib/standard/state-primitive'
import { listContractsForOrg } from '@/lib/contracts/contracts-engine'
import { computeSubjectHash } from '@/lib/coordination/subject-hash'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { checkExecutionStatus } from '@/lib/execution/kill-switch'
import { checkBudgetExceeded } from '@/lib/execution/budgets'
import { shouldBlock } from '@/lib/execution/circuit-breaker'
import { DEV_WORKSPACE_SUBJECT_TYPE } from '@/lib/operator/dev-workspace-profile'
import { hasAuthorityGrant } from '@/lib/operator/authority-grants'

export type ValidationDecision =
  | 'proceed'
  | 'awaiting_approval'
  | 'blocked'
  | 'needs_user_action'
  | 'no_plan'

export interface BlockingReason {
  code: string
  message: string
  fix?: string
}

export interface ValidateProposalResult {
  decision: ValidationDecision
  blockingReasons: BlockingReason[]
  approvalType?: string
  safePlan?: PlanEngineOutput
}

export interface ValidateProposalInput {
  proposal: CommandProposal
  orgId: string
  deviceId?: string | null
  operationalState: OperationalState | null
  subjectHash?: string | null
  subjectType?: string | null
  subjectFingerprint?: string | null
  /** V5.1 dev_workspace: block if false */
  runtimeNodeAvailable?: boolean
  /** V5.1 dev_workspace: block if false when subject is dev_workspace */
  repoDetected?: boolean
}

/**
 * Validate proposal against contracts, guardian, budgets, kill switch, circuit.
 * Returns decision and top 3 blocking reasons. Never executes.
 */
export async function validateProposal(input: ValidateProposalInput): Promise<ValidateProposalResult> {
  const { proposal, orgId, deviceId, operationalState, subjectHash, subjectType, subjectFingerprint, runtimeNodeAvailable, repoDetected } = input
  const blockingReasons: BlockingReason[] = []
  const supabase = await import('@/lib/supabase/service').then((m) => m.createServiceClient())

  if (subjectType === DEV_WORKSPACE_SUBJECT_TYPE) {
    if (runtimeNodeAvailable === false) {
      blockingReasons.push({ code: 'runtime_not_installed', message: 'Runtime node not installed.', fix: 'Install runtime to run dev tasks.' })
      return { decision: 'blocked', blockingReasons: blockingReasons.slice(0, 3) }
    }
    if (repoDetected === false) {
      blockingReasons.push({ code: 'repo_not_detected', message: 'Repo not detected.', fix: 'Run from a repo or specify path.' })
      return { decision: 'blocked', blockingReasons: blockingReasons.slice(0, 3) }
    }
    const hasRepairStep = proposal.steps.some((s) => s.actionKey?.toLowerCase().includes('repair') || s.payload?.action_family === 'repair_state')
    if (hasRepairStep) {
      const sh = subjectHash ?? (subjectType && subjectFingerprint ? computeSubjectHash(subjectType, subjectFingerprint) : null)
      const hasGrant = await hasAuthorityGrant(supabase, orgId, sh, 'repair_state')
      if (!hasGrant && proposal.approval_mode === 'auto') {
        blockingReasons.push({ code: 'dev_confirm_once', message: 'Code changes require confirmation.', fix: 'Approve in Action required.' })
        return { decision: 'awaiting_approval', blockingReasons: blockingReasons.slice(0, 3), approvalType: 'confirm_once' }
      }
    }
  }

  const { mode: guardianMode } = await getSystemProtocolMode()
  if (guardianMode === 'halted' || guardianMode === 'unsafe') {
    blockingReasons.push({ code: 'guardian', message: 'System is in safe mode.', fix: 'Retry later.' })
    return { decision: 'blocked', blockingReasons: blockingReasons.slice(0, 3) }
  }

  const kill = await checkExecutionStatus(supabase, orgId)
  if (!kill.allowed) {
    blockingReasons.push({ code: 'kill_switch', message: kill.reasonCode ?? 'Execution paused.', fix: 'Check status.' })
    return { decision: 'blocked', blockingReasons: blockingReasons.slice(0, 3) }
  }

  const budget = await checkBudgetExceeded(supabase, orgId, 'actions_per_hour')
  if (budget.exceeded) {
    blockingReasons.push({ code: 'budget', message: 'Usage limit reached.', fix: 'Upgrade or wait.' })
    return { decision: 'blocked', blockingReasons: blockingReasons.slice(0, 3) }
  }

  const circuit = await shouldBlock(supabase, orgId, 'execution')
  if (circuit.blocked) {
    blockingReasons.push({ code: 'circuit', message: 'Temporarily paused.', fix: 'Retry later.' })
    return { decision: 'blocked', blockingReasons: blockingReasons.slice(0, 3) }
  }

  if (operationalState?.assumed || operationalState?.reliance === 'must_rely' || operationalState?.finality === 'irreversible') {
    blockingReasons.push({ code: 'no_execution', message: 'Subject is not executable.', fix: 'Verify reference.' })
    return { decision: 'blocked', blockingReasons: blockingReasons.slice(0, 3) }
  }

  const contracts = await listContractsForOrg(supabase, orgId)
  const sh = subjectHash ?? (subjectType && subjectFingerprint ? computeSubjectHash(subjectType, subjectFingerprint) : null)
  const hasContract = sh ? contracts.some((c) => c.scope_type === 'subject' && c.scope_hash === sh) : false

  if (!hasContract && proposal.risk_level !== 'low') {
    blockingReasons.push({ code: 'no_contract', message: 'Allow Operator first.', fix: 'Approve in Action required.' })
    return { decision: 'awaiting_approval', blockingReasons: blockingReasons.slice(0, 3), approvalType: 'allow_operator' }
  }

  if (proposal.risk_level === 'high' && proposal.approval_mode !== 'always_confirm') {
    blockingReasons.push({ code: 'destructive', message: 'This step needs confirmation.', fix: 'Approve in Action required.' })
    return { decision: 'awaiting_approval', blockingReasons: blockingReasons.slice(0, 3), approvalType: 'destructive_step' }
  }

  const hasBrowserStep = proposal.steps.some((s) => s.plane_hint === 'browser')
  if (hasBrowserStep && !deviceId) {
    blockingReasons.push({ code: 'browser_requires_device', message: 'Pair a device for browser actions.', fix: 'Pair device.' })
    return { decision: 'needs_user_action', blockingReasons: blockingReasons.slice(0, 3) }
  }

  if (proposal.steps.length === 0 && !operationalState) {
    blockingReasons.push({ code: 'no_plan', message: 'Could not determine steps.', fix: 'Specify system or reference.' })
    return { decision: 'no_plan', blockingReasons: blockingReasons.slice(0, 3) }
  }

  return { decision: 'proceed', blockingReasons: [] }
}
