/**
 * V9 — Deterministic Command Pipeline
 * Always returns one of 5 outcomes with next action:
 * - executed (done)
 * - approval_required (action required)
 * - connect_required (needs provider/system)
 * - continue_on_device (manual login required)
 * - clarify (ask max 2 questions)
 * 
 * V11: Enhanced with chaos guard for dead-end prevention
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { CommandProposal } from '@/lib/agent/proposal-types'
import type { CompiledIntent } from '@/lib/intents/compiler'
import { createApprovalRequest } from '@/lib/operator/approvals'
import { computeSubjectHash } from '@/lib/coordination/subject-hash'
import { DEV_WORKSPACE_SUBJECT_TYPE } from '@/lib/operator/dev-workspace-profile'
import { createServiceClient } from '@/lib/supabase/service'
import { assertValidOutcome } from '@/lib/v11/chaos-guard'

export type CommandOutcome =
  | 'executed'
  | 'approval_required'
  | 'connect_required'
  | 'continue_on_device'
  | 'clarify'

export interface CommandPipelineResult {
  outcome: CommandOutcome
  command_id: string
  message: string
  approval_id?: string
  questions?: Array<{ question: string; options: string[] }>
  cta_url?: string
  cta_text?: string
  resume_url?: string
  handoff_code?: string
}

export interface OrgState {
  hasConnectors: boolean
  hasBrowser: boolean
  hasRuntime: boolean
  deviceType?: 'mobile' | 'desktop' | 'extension'
  availableSystems?: string[]
}

export interface PlanTaskExecutionInput {
  text: string
  compiledIntent: CompiledIntent
  proposal: CommandProposal
  orgId: string
  orgState: OrgState
  commandId: string
  subjectType?: string | null
  subjectFingerprint?: string | null
  subjectHash?: string | null
}

/**
 * Plan task execution deterministically.
 * Returns one of 5 outcomes with next action.
 */
export async function planTaskExecution(
  supabase: SupabaseClient,
  input: PlanTaskExecutionInput
): Promise<CommandPipelineResult> {
  const { text, compiledIntent, proposal, orgId, orgState, commandId, subjectType, subjectFingerprint, subjectHash } = input
  const service = createServiceClient()

  // 1. Check if requires input (clarify)
  if (compiledIntent.requires_input || proposal.notes.length > 0) {
    const questions: Array<{ question: string; options: string[] }> = []
    
    // Generate max 2 questions based on missing info
    if (!subjectType && compiledIntent.subject_candidates.length === 0) {
      questions.push({
        question: 'Which system should handle this?',
        options: ['Gmail', 'Slack', 'Stripe', 'Jira', 'Other'],
      })
    }
    if (proposal.goal.length < 10) {
      questions.push({
        question: 'What outcome do you want?',
        options: ['Complete task', 'Check status', 'Update record', 'Other'],
      })
    }
    
    if (questions.length > 0) {
      const { id: approvalId } = await createApprovalRequest(service, {
        organization_id: orgId,
        subject_type: 'command',
        subject_fingerprint: commandId,
        subject_hash: subjectHash ?? computeSubjectHash('command', commandId),
        approval_type: 'clarify_command',
        requested_action_family: 'clarify',
        reason_code: 'requires_input',
        reason_statement: 'Need a bit more information to proceed.',
        explanation: {
          what: 'Need more details.',
          why: 'Command was not specific enough.',
          next: 'Answer questions to continue.',
          responsibility: 'User',
        },
      })
      
      return {
        outcome: 'clarify',
        command_id: commandId,
        message: 'Need a bit more information to proceed.',
        approval_id: approvalId,
        questions: questions.slice(0, 2), // Max 2 questions
      }
    }
  }

  // 2. Check if system missing (connect_required)
  const needsConnector = compiledIntent.subject_candidates.length > 0 && !orgState.hasConnectors
  const needsBrowser = proposal.steps.some((s) => s.plane_hint === 'browser') && !orgState.hasBrowser
  const needsRuntime = subjectType === DEV_WORKSPACE_SUBJECT_TYPE && !orgState.hasRuntime

  if (needsConnector && !needsBrowser && !needsRuntime) {
    // Determine best provider suggestion based on intent
    let suggestedProvider = 'stripe'
    if (text.toLowerCase().includes('email') || text.toLowerCase().includes('gmail')) {
      suggestedProvider = 'gmail'
    } else if (text.toLowerCase().includes('slack') || text.toLowerCase().includes('message')) {
      suggestedProvider = 'slack'
    } else if (text.toLowerCase().includes('ticket') || text.toLowerCase().includes('support')) {
      suggestedProvider = 'zendesk'
    } else if (text.toLowerCase().includes('issue') || text.toLowerCase().includes('jira')) {
      suggestedProvider = 'jira'
    } else if (text.toLowerCase().includes('code') || text.toLowerCase().includes('github')) {
      suggestedProvider = 'github'
    }

    const { id: approvalId } = await createApprovalRequest(service, {
      organization_id: orgId,
      subject_type: 'command',
      subject_fingerprint: commandId,
      subject_hash: subjectHash ?? computeSubjectHash('command', commandId),
      approval_type: 'connect_provider',
      requested_action_family: 'connect',
      reason_code: 'system_missing',
      reason_statement: `Connect ${suggestedProvider} to continue.`,
      explanation: {
        what: `Connect ${suggestedProvider} to handle this.`,
        why: 'This task requires a connected system.',
        next: 'Connect in integrations.',
        responsibility: 'User',
      },
    })

    return {
      outcome: 'connect_required',
      command_id: commandId,
      message: `Connect ${suggestedProvider} to continue.`,
      approval_id: approvalId,
      cta_url: `/org/${orgId}/integrations?provider=${suggestedProvider}`,
      cta_text: 'Connect',
    }
  }

  // 3. Check if browser needed but not paired (continue_on_device)
  if (needsBrowser && !orgState.hasBrowser) {
    // Generate resume URL and handoff code
    const handoffCode = `handoff-${Date.now()}-${Math.random().toString(36).substring(7)}`
    const resumeUrl = `/public/install?pair=1&resume=${commandId}&code=${handoffCode}`

    const { id: approvalId } = await createApprovalRequest(service, {
      organization_id: orgId,
      subject_type: 'command',
      subject_fingerprint: commandId,
      subject_hash: subjectHash ?? computeSubjectHash('command', commandId),
      approval_type: 'pair_device',
      requested_action_family: 'pair',
      reason_code: 'browser_not_paired',
      reason_statement: 'Pair a device to continue.',
      explanation: {
        what: 'This needs browser access.',
        why: 'Browser actions require a paired device.',
        next: 'Continue on paired device.',
        responsibility: 'User',
      },
    })

    return {
      outcome: 'continue_on_device',
      command_id: commandId,
      message: 'Continue on paired device.',
      approval_id: approvalId,
      resume_url: resumeUrl,
      handoff_code: handoffCode,
    }
  }

  // 4. Check if runtime needed but not installed (install_runtime_node)
  if (needsRuntime && !orgState.hasRuntime) {
    const { id: approvalId } = await createApprovalRequest(service, {
      organization_id: orgId,
      subject_type: 'command',
      subject_fingerprint: commandId,
      subject_hash: subjectHash ?? computeSubjectHash('command', commandId),
      approval_type: 'install_runtime_node',
      requested_action_family: 'install',
      reason_code: 'runtime_not_installed',
      reason_statement: 'Install runtime node to continue.',
      explanation: {
        what: 'This needs runtime access.',
        why: 'Dev workspace tasks require runtime node.',
        next: 'Install runtime node.',
        responsibility: 'User',
      },
    })

    return {
      outcome: 'connect_required',
      command_id: commandId,
      message: 'Install runtime node to continue.',
      approval_id: approvalId,
      cta_url: '/public/runtime',
      cta_text: 'Install',
    }
  }

  // 5. Check if approval required (approval_required)
  if (proposal.risk_level === 'high' || proposal.approval_mode === 'always_confirm' || proposal.approval_mode === 'confirm_once') {
    const approvalType = proposal.risk_level === 'high' ? 'destructive_step' : 'confirm_once'
    const { id: approvalId } = await createApprovalRequest(service, {
      organization_id: orgId,
      subject_type: subjectType ?? 'command',
      subject_fingerprint: subjectFingerprint ?? commandId,
      subject_hash: subjectHash ?? computeSubjectHash(subjectType ?? 'command', subjectFingerprint ?? commandId),
      approval_type: approvalType,
      requested_action_family: proposal.steps[0]?.actionKey?.split('_')[0] ?? 'execute',
      reason_code: 'approval_required',
      reason_statement: 'Action requires approval.',
      explanation: {
        what: 'This step needs confirmation.',
        why: proposal.risk_level === 'high' ? 'This is a high-risk action.' : 'Confirmation required.',
        next: 'Approve in Action required.',
        responsibility: 'User',
      },
    })

    return {
      outcome: 'approval_required',
      command_id: commandId,
      message: 'Action requires approval.',
      approval_id: approvalId,
    }
  }

  // 6. Default: executed (will be handled by caller after plan generation)
  const result = {
    outcome: 'executed' as const,
    command_id: commandId,
    message: 'Handling it.',
  }
  
  // V11: Assert valid outcome (dead-end prevention)
  return assertValidOutcome(result)
}

/**
 * Detect device type from headers
 */
export function detectDeviceType(request: Request): 'mobile' | 'desktop' | 'extension' | undefined {
  const userAgent = request.headers.get('user-agent') || ''
  const deviceTypeHeader = request.headers.get('x-device-type')
  
  if (deviceTypeHeader) {
    if (deviceTypeHeader === 'mobile') return 'mobile'
    if (deviceTypeHeader === 'desktop') return 'desktop'
    if (deviceTypeHeader === 'extension') return 'extension'
  }
  
  if (userAgent.includes('Mobile') || userAgent.includes('Android') || userAgent.includes('iPhone')) {
    return 'mobile'
  }
  
  return 'desktop'
}

/**
 * Get available systems from headers
 */
export function getAvailableSystems(request: Request): string[] {
  const systemsHeader = request.headers.get('x-available-systems')
  if (systemsHeader) {
    try {
      return JSON.parse(systemsHeader) as string[]
    } catch {
      return []
    }
  }
  return []
}
