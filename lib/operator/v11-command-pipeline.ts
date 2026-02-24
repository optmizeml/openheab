/**
 * V11 — Real Command Pipeline
 * Production-hardened wrapper around routeExecutionPlan()
 * Never bypasses Guardian, budgets, scopes, or safety gates
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { compileTaskToIntent, type CompiledIntent } from '@/lib/intents/compiler'
import { interpretCommand, type CommandProposal } from '@/lib/agent/operator-brain'
import { validateProposal } from '@/lib/operator/command-validator'
import { computeSubjectHash } from '@/lib/coordination/subject-hash'
import { buildOperationalState, buildOperationalStateFromDerived } from '@/lib/standard/state-primitive'
import { computeExecutionPlan } from '@/lib/execution/plan/plan-engine'
import { safeExecute } from '@/lib/execution/safe-execute'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { recordGrowthEvent } from '@/lib/metrics/growth-metrics'
import { checkFreeTierLimits, createUpgradeApproval } from '@/lib/v11/monetization-lock'
import { checkHealthAndSetStrictMode, isStrictModeEnabled } from '@/lib/v11/health-guard'
import { checkQueueDepth, checkConcurrencyLimits } from '@/lib/v11/load-shock'
import { assertValidOutcome } from '@/lib/v11/chaos-guard'
import { detectCandidateSystems, getConnectOptionsForCategory } from '@/lib/v12_1/system-detection'
import { classifyCommandExpectation, getCalmClarificationMessage, isSafeToExecute } from '@/lib/v12/expectation-guard'
import { shouldRouteInStrictMode, applySafeFlowBias } from '@/lib/v12/safe-flow-biasing'
import { checkTemplateHealth } from '@/lib/v12/template-health-monitor'
import { toCalmFailure } from '@/lib/v12/calm-failures'
import { createApprovalRequest } from '@/lib/operator/approvals'
import { DEV_WORKSPACE_SUBJECT_TYPE } from '@/lib/operator/dev-workspace-profile'

export type CommandOutcomeV11 =
  | 'executed'
  | 'approval_required'
  | 'clarification_required'
  | 'connect_required'
  | 'health_locked'
  | 'system_selection_required'

export interface ExecuteCommandV11Result {
  status: CommandOutcomeV11
  approval_id?: string
  reference?: string
  message: string
  cta_url?: string
  cta_text?: string
  systemOptions?: Array<{ id: string; displayName: string }>
  connectOptions?: Array<{ type: string; label: string }>
}

export interface ExecuteCommandV11Input {
  text: string
  orgId: string
  profileType: 'free' | 'pro' | 'enterprise'
  userId: string
  commandId: string
  subjectType?: string | null
  subjectFingerprint?: string | null
  connectionId?: string | null
  deviceId?: string | null
  runtimeNodeAvailable?: boolean
}

const MAX_INPUT_LENGTH = 500
const DANGEROUS_PATTERNS = [
  /<script/i,
  /javascript:/i,
  /on\w+\s*=/i,
  /eval\(/i,
  /exec\(/i,
  /system\(/i,
]

/**
 * Sanitize input: max 500 chars, strip HTML/markdown, reject dangerous patterns
 */
function sanitizeInput(text: string): { valid: boolean; sanitized?: string; error?: string } {
  if (!text || typeof text !== 'string') {
    return { valid: false, error: 'Input required' }
  }

  const trimmed = text.trim()
  if (trimmed.length === 0) {
    return { valid: false, error: 'Input cannot be empty' }
  }

  if (trimmed.length > MAX_INPUT_LENGTH) {
    return { valid: false, error: `Input exceeds ${MAX_INPUT_LENGTH} characters` }
  }

  // Strip HTML tags
  let sanitized = trimmed.replace(/<[^>]*>/g, '')

  // Strip markdown code blocks and links
  sanitized = sanitized.replace(/```[\s\S]*?```/g, '')
  sanitized = sanitized.replace(/`[^`]*`/g, '')
  sanitized = sanitized.replace(/\[([^\]]*)\]\([^\)]*\)/g, '$1')

  // Check for dangerous patterns
  for (const pattern of DANGEROUS_PATTERNS) {
    if (pattern.test(sanitized)) {
      return { valid: false, error: 'Input contains unsafe content' }
    }
  }

  return { valid: true, sanitized }
}

/**
 * V11 Command Pipeline
 * Real, production-safe execution wrapper
 */
export async function executeCommandV11(
  supabase: SupabaseClient,
  input: ExecuteCommandV11Input
): Promise<ExecuteCommandV11Result> {
  const { text, orgId, profileType, userId, commandId, subjectType, subjectFingerprint, connectionId, deviceId, runtimeNodeAvailable } = input
  const service = createServiceClient()

  // 1. Sanitize input
  const sanitizeResult = sanitizeInput(text)
  if (!sanitizeResult.valid) {
    return {
      status: 'clarification_required',
      message: sanitizeResult.error || 'Invalid input',
    }
  }
  const sanitizedText = sanitizeResult.sanitized!

  // 2. Check health guard (strict mode)
  await checkHealthAndSetStrictMode(service, orgId)
  const strictMode = await isStrictModeEnabled(service, orgId)
  if (strictMode) {
    // In strict mode, require approval for all commands
    const approvalId = await createUpgradeApproval(service, orgId, 'strict_mode', {
      summary: 'System is in strict mode',
      why: 'First command success rate is below threshold',
      next: 'Approval required for all commands',
    })
    return {
      status: 'approval_required',
      approval_id: approvalId,
      message: 'System is in strict mode. Approval required.',
    }
  }

  // 3. Deterministic compileTaskToIntent (same input → same hash)
  const compiledIntent: CompiledIntent = compileTaskToIntent(sanitizedText, { organizationId: orgId })

  // 4. Interpret command (proposal generation)
  const proposal: CommandProposal = await interpretCommand({ text: sanitizedText })

  // 5. Check queue depth (load shock guard)
  const queueCheck = await checkQueueDepth(service, orgId)
  if (!queueCheck.allowed) {
    return {
      status: 'approval_required',
      approval_id: queueCheck.approvalId,
      message: queueCheck.message || "Processing is delayed. I'll handle this shortly.",
    }
  }

  // V12: Check concurrency limits
  if (proposal.steps.some((s) => s.plane_hint === 'sidecar')) {
    const concurrencyCheck = await checkConcurrencyLimits(service, orgId, 'sidecar')
    if (!concurrencyCheck.allowed) {
      return {
        status: 'approval_required',
        message: concurrencyCheck.message || "Processing is delayed. I'll handle this shortly.",
      }
    }
  }

  if (proposal.steps.some((s) => s.plane_hint === 'runtime_node')) {
    const concurrencyCheck = await checkConcurrencyLimits(service, orgId, 'runtime_node')
    if (!concurrencyCheck.allowed) {
      return {
        status: 'approval_required',
        message: concurrencyCheck.message || "Processing is delayed. I'll handle this shortly.",
      }
    }
  }

  // 6. Check free tier limits
  const requiresBrowser = proposal.steps.some((s) => s.plane_hint === 'sidecar' || s.plane_hint === 'browser')
  const limitCheck = await checkFreeTierLimits(service, orgId, profileType, {
    requiresBrowser,
    requiresRuntime: runtimeNodeAvailable || false,
    actionFamily: proposal.steps[0]?.actionKey?.split('_')[0] || 'execute',
  })
  if (!limitCheck.allowed) {
    return {
      status: 'approval_required',
      approval_id: limitCheck.approvalId,
      message: limitCheck.message || 'Upgrade required',
      cta_url: limitCheck.redirectUrl,
      cta_text: 'Upgrade',
    }
  }

  // V12.1: System detection and auto-routing
  const systemDetection = await detectCandidateSystems(service, sanitizedText, orgId)

  // If category detected and systems found
  if (systemDetection.category && systemDetection.connectedSystems.length > 0) {
    // Exactly one system → auto-route
    if (systemDetection.connectedSystems.length === 1) {
      const selectedSystem = systemDetection.connectedSystems[0]
      
      // Inject system into intent automatically
      const enhancedIntent = {
        ...compiledIntent,
        subject_candidates: [
          {
            subject_type: selectedSystem.type,
            subject_fingerprint: selectedSystem.id,
            subject_hash: computeSubjectHash(selectedSystem.type, selectedSystem.id),
          },
        ],
      }

      // Update proposal with detected system
      proposal.systems = [selectedSystem.type]
      
      // Track autodetect success
      await recordGrowthEvent(service, orgId, 'system_autodetect_success').catch(() => {})

      // Proceed as supported_pattern (will be validated below)
    } else {
      // Multiple systems → show selection
      return {
        status: 'system_selection_required',
        message: 'Which system should I use?',
        systemOptions: systemDetection.connectedSystems.map((s) => ({
          id: s.id,
          displayName: s.displayName,
        })),
      }
    }
  }

  // If category detected but no systems connected
  if (systemDetection.category && systemDetection.connectedSystems.length === 0) {
    const connectOptions = getConnectOptionsForCategory(systemDetection.category)
    const suggestedProvider = connectOptions[0]?.type || 'stripe'
    
    const commandId = `connect-${Date.now()}`
    const { id: approvalId } = await createApprovalRequest(service, {
      organization_id: orgId,
      subject_type: 'command',
      subject_fingerprint: commandId,
      subject_hash: computeSubjectHash('command', commandId),
      approval_type: 'connect_provider',
      requested_action_family: 'connect',
      reason_code: 'system_missing',
      reason_statement: 'Connect a system so I can handle this.',
      explanation: {
        what: 'Connect a system so I can handle this.',
        why: 'This task requires a connected system.',
        next: 'Connect in integrations.',
        responsibility: 'User',
      },
    })

    return {
      status: 'connect_required',
      approval_id: approvalId,
      message: 'Connect a system so I can handle this.',
      connectOptions,
      cta_url: `/org/${orgId}/integrations?provider=${suggestedProvider}`,
      cta_text: 'Connect',
    }
  }

  // V12: Classify command expectation (fallback if no system detected)
  const expectationResult = classifyCommandExpectation(sanitizedText, compiledIntent, proposal)
  
  // V12: Check if safe to execute in strict mode
  if (strictMode && !shouldRouteInStrictMode(expectationResult.classification, strictMode)) {
    return {
      status: 'clarification_required',
      message: getCalmClarificationMessage(expectationResult.classification) || 'To do this safely, I need to know which system to work in.',
    }
  }

  // V12: Check if command is safe to execute
  if (!isSafeToExecute(expectationResult)) {
    return {
      status: 'clarification_required',
      message: expectationResult.message || getCalmClarificationMessage(expectationResult.classification),
    }
  }

  // V12: Apply safe flow biasing
  const flowBias = applySafeFlowBias(sanitizedText, compiledIntent, proposal)

  // V12: Check template health for browser actions
  if (proposal.steps.some((s) => s.plane_hint === 'sidecar' || s.plane_hint === 'browser')) {
    const targetSystem = proposal.systems[0] || 'browser'
    const templateHealth = await checkTemplateHealth(service, targetSystem)
    if (templateHealth.disabled) {
      return {
        status: 'approval_required',
        message: templateHealth.message || "We're updating this integration to keep it reliable.",
      }
    }
  }

  // 7. Validate proposal
  const subjectHash = subjectType && subjectFingerprint
    ? computeSubjectHash(subjectType, subjectFingerprint)
    : compiledIntent.subject_candidates[0]?.subject_hash ?? computeSubjectHash('command', commandId)

  const validationResult = await validateProposal({
    proposal,
    orgId,
    operationalState: null,
    subjectType: subjectType ?? compiledIntent.subject_candidates[0]?.subject_type ?? null,
    subjectFingerprint: subjectFingerprint ?? compiledIntent.subject_candidates[0]?.subject_fingerprint ?? null,
    subjectHash,
  })

  if (validationResult.decision === 'blocked') {
    // V12: Convert to calm failure message
    const blockingReason = validationResult.blockingReasons[0]
    const calmMessage = toCalmFailure(new Error(blockingReason?.message || 'Execution blocked'))
    return {
      status: 'approval_required',
      message: calmMessage.message,
    }
  }

  if (validationResult.decision === 'needs_user_action') {
    return {
      status: 'clarification_required',
      message: 'I need a bit more information to do this safely.',
    }
  }

  // 8. Check if system missing (connect_required)
  const needsConnector = compiledIntent.subject_candidates.length > 0 && !connectionId
  if (needsConnector && proposal.systems.length > 0) {
    const suggestedProvider = proposal.systems[0] || 'stripe'
    const commandId = `connect-${Date.now()}`
    const { id: approvalId } = await createApprovalRequest(service, {
      organization_id: orgId,
      subject_type: 'command',
      subject_fingerprint: commandId,
      subject_hash: computeSubjectHash('command', commandId),
      approval_type: 'connect_provider',
      requested_action_family: 'connect',
      reason_code: 'system_missing',
      reason_statement: `Connect ${suggestedProvider} to continue`,
      explanation: {
        what: `Connect ${suggestedProvider}`,
        why: 'This task requires a connected system',
        next: 'Connect in integrations',
        responsibility: 'User',
      },
    })
    return {
      status: 'connect_required',
      approval_id: approvalId,
      message: `Connect ${suggestedProvider} to continue`,
      cta_url: `/org/${orgId}/integrations?provider=${suggestedProvider}`,
      cta_text: 'Connect',
    }
  }

  // 9. Check if approval required
  if (proposal.risk_level === 'high' || proposal.approval_mode === 'always_confirm' || proposal.approval_mode === 'confirm_once') {
    const approvalType = proposal.risk_level === 'high' ? 'destructive_step' : 'confirm_once'
    const { id: approvalId } = await createApprovalRequest(service, {
      organization_id: orgId,
      subject_type: subjectType ?? 'command',
      subject_fingerprint: subjectFingerprint ?? commandId,
      subject_hash: subjectHash,
      approval_type: approvalType,
      requested_action_family: proposal.steps[0]?.actionKey?.split('_')[0] ?? 'execute',
      reason_code: 'approval_required',
      reason_statement: 'Action requires approval',
      explanation: {
        what: 'This step needs confirmation',
        why: proposal.risk_level === 'high' ? 'High-risk action' : 'Confirmation required',
        next: 'Approve in Action required',
        responsibility: 'User',
      },
    })
    return {
      status: 'approval_required',
      approval_id: approvalId,
      message: 'Action requires approval',
    }
  }

  // 10. Build operational state
  const subjectTypeRes = subjectType ?? compiledIntent.subject_candidates[0]?.subject_type ?? 'command'
  const subjectFingerprintRes = subjectFingerprint ?? compiledIntent.subject_candidates[0]?.subject_fingerprint ?? commandId
  let operationalState = await buildOperationalState({
    organizationId: orgId,
    subjectType: subjectTypeRes,
    subjectFingerprint: subjectFingerprintRes,
  })
  if (!operationalState) {
    operationalState = buildOperationalStateFromDerived({
      subjectType: subjectTypeRes,
      subjectFingerprint: subjectFingerprintRes,
      state: 'derived',
      finality: 'soft',
      assumed: false,
      effective_at: new Date().toISOString(),
    })
  }

  // 11. Get guardian mode
  const { mode: guardianMode } = await getSystemProtocolMode()

  // 12. Compute execution plan
  const plan = await computeExecutionPlan({
    operational: operationalState,
    guardianMode,
    organizationId: orgId,
    connectionId: connectionId ?? null,
    deviceId: deviceId ?? null,
    runtimeNodeAvailable: runtimeNodeAvailable ?? false,
  })

  if (plan.plane === 'none') {
    return {
      status: 'approval_required',
      message: plan.manualLoginRequired ? 'Manual login required' : 'Execution not possible',
    }
  }

  // 13. Create execution event
  const { generateExecutionEventId } = await import('@/lib/anchor/event-identity')
  const executionEventId = generateExecutionEventId()

  // 14. Route execution plan via safe envelope (guardian, circuit, proof)
  const routeResult = await safeExecute({
    organizationId: orgId,
    subjectType: operationalState.subject.type,
    subjectFingerprint: operationalState.subject.fingerprint,
    executionEventId,
    plan,
    connectionId: connectionId ?? null,
    deviceId: deviceId ?? null,
  }, { circuitKey: `${orgId}:${operationalState.subject.type}` })

  if (!routeResult.routed) {
    // V12: Convert to calm failure message
    const calmMessage = toCalmFailure(new Error(routeResult.error || 'Execution routing failed'))
    return {
      status: routeResult.manualLoginRequired ? 'connect_required' : 'approval_required',
      message: calmMessage.message,
    }
  }

  // 15. Record metrics
  await recordGrowthEvent(service, orgId, 'first_command_success').catch(() => {})

  // 16. Generate proof reference
  const reference = `executionos://ref/${executionEventId}`

  return {
    status: 'executed',
    reference,
    message: 'Handling it.',
  }
}
