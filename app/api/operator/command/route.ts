/**
 * ExecutionOS V5 — One-line command. command_requests + agent proposal + validator. Execution only via routeExecutionPlan.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { createHash } from 'crypto'
import { compileTaskToIntent } from '@/lib/intents/compiler'
import { interpretCommand } from '@/lib/agent/operator-brain'
import { validateProposal } from '@/lib/operator/command-validator'
import { createApprovalRequest } from '@/lib/operator/approvals'
import { computeSubjectHash } from '@/lib/coordination/subject-hash'
import { buildOperationalState } from '@/lib/standard/state-primitive'
import { computeExecutionPlan } from '@/lib/execution/plan/plan-engine'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { safeExecute } from '@/lib/execution/safe-execute'
import { createExecutionEvent } from '@/lib/anchor/event-identity'
import { DEV_WORKSPACE_SUBJECT_TYPE } from '@/lib/operator/dev-workspace-profile'
import { recordGrowthEvent } from '@/lib/metrics/growth-metrics'
import { sanitizeCommandText } from '@/lib/security/v6-input-sanitization'
import { checkRateLimit } from '@/lib/security/v6-rate-limiting'
import { verifyCSRFToken } from '@/lib/security/v6-csrf'
import { recordFirstCommandAttempt } from '@/lib/metrics/v6-first-command'
import { validateCommandInput, checkCommandRateLimit, verifyCSRFTokenV8 } from '@/lib/security/v8-global-lock'
import { guardFirstCommand } from '@/lib/launch/first-command-guard'
import { getActionFamily } from '@/lib/coordination/action-family'
import { planTaskExecution, detectDeviceType, getAvailableSystems } from '@/lib/operator/v9-command-pipeline'
import { assertValidOutcome } from '@/lib/v11/chaos-guard'
import { checkQueueDepth } from '@/lib/v11/load-shock'
import { isNewSoloUser, createImmediateConnectApproval } from '@/lib/v11/first-impression-lock'
import { detectCandidateSystems, getConnectOptionsForCategory } from '@/lib/v12_1/system-detection'
import { getContextualAutofillSystem } from '@/lib/v12_2/context-autofill'
import { recordSystemUsage } from '@/lib/v12_2/system-memory'
import { getPassiveTabContext } from '@/lib/v12_3/passive-tab-context'
import { checkGlobalCommandRate } from '@/lib/v12_3/global-rate-enforcement'
import { isCircuitOpen, CIRCUIT_OPEN_MESSAGE } from '@/lib/v12_3/system-circuit-breaker'
import { sanitizeResponse } from '@/lib/v12_3/data-integrity'
import { logCommandOutcome } from '@/lib/v12_3/structured-log'
import { isUserInV12_3 } from '@/lib/v12_4/feature-flags'
import { shouldRunShadow, recordShadowDecision } from '@/lib/v12_4/shadow-routing'
import { pushIntent, pushOutcome } from '@/lib/runtime/context-memory'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

function textHash(text: string): string {
  return createHash('sha256').update(text).digest('hex')
}

function sanitizeContext(ctx: { current_url?: string; selected_text?: string } | null): { current_url?: string; selected_text?: string } | null {
  if (!ctx) return null
  const u = typeof ctx.current_url === 'string' ? ctx.current_url.slice(0, 256) : undefined
  const s = typeof ctx.selected_text === 'string' ? ctx.selected_text.slice(0, 500) : undefined
  if (!u && !s) return null
  return { current_url: u, selected_text: s }
}

const COMMAND_TIMEOUT_MS = 30000 // V5.2: 30s hard cap

export async function POST(request: NextRequest) {
  const timeoutController = new AbortController()
  const timeoutId = setTimeout(() => timeoutController.abort(), COMMAND_TIMEOUT_MS)
  
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      clearTimeout(timeoutId)
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // V8: Enhanced security lock
    const csrfCheckV8 = await verifyCSRFTokenV8(request)
    if (!csrfCheckV8.valid) {
      clearTimeout(timeoutId)
      return NextResponse.json({ error: csrfCheckV8.error || 'CSRF validation failed' }, { status: 403 })
    }
    
    // V8: Command-specific rate limiting (10/min/IP)
    const commandRateLimitCheck = checkCommandRateLimit(request)
    if (!commandRateLimitCheck.allowed) {
      clearTimeout(timeoutId)
      return NextResponse.json(
        { error: 'Rate limit exceeded. Please try again shortly.', resetAt: commandRateLimitCheck.resetAt },
        { status: 429 }
      )
    }
    
    const body = await request.json().catch(() => ({})) as { text?: string; privacy_mode?: string; context?: { current_url?: string; selected_text?: string } }
    const rawText = typeof body.text === 'string' ? body.text.trim() : ''
    if (!rawText) return NextResponse.json({ error: 'text required' }, { status: 400 })
    
    // V8: Enhanced input validation (max 500 chars, strip HTML, no markdown injection)
    const validateResult = validateCommandInput(rawText)
    if (!validateResult.valid) {
      clearTimeout(timeoutId)
      return NextResponse.json({ error: validateResult.error || 'Invalid input' }, { status: 400 })
    }
    const text = validateResult.sanitized || ''

    const privacy_mode = body.privacy_mode === 'standard' ? 'standard' : 'strict'
    const context = sanitizeContext(body.context ?? null)

    const { data: member } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle()
    const organization_id = (member as { organization_id?: string } | null)?.organization_id
    if (!organization_id) return NextResponse.json({ error: 'No organization' }, { status: 403 })

    pushIntent(organization_id, { summary: text.slice(0, 200), at: new Date().toISOString() })

    const service = createServiceClient()
    const now = new Date().toISOString()
    const hash = textHash(text)

    const { data: cmdRow, error: cmdErr } = await service
      .from('command_requests')
      .insert({
        organization_id,
        user_id: user.id,
        device_id: null,
        text_hash: hash,
        raw_text: privacy_mode === 'standard' ? text : null,
        privacy_mode,
        status: 'received',
        explanation: null,
        updated_at: now,
      })
      .select('id')
      .single()

    if (cmdErr || !cmdRow) {
      return NextResponse.json({ error: 'Command intake failed' }, { status: 500 })
    }
    const commandId = (cmdRow as { id: string }).id

    await service.from('command_requests').update({ status: 'planning', updated_at: now }).eq('id', commandId)

    const compiled = compileTaskToIntent(text, { organizationId: organization_id })
    const proposal = await interpretCommand({ text, context: context ?? undefined })

    // V12.4: Rollout gate — fallback to V12.2 routing when not in exposure
    const inV12_3 = isUserInV12_3(organization_id)
    
    // V12.1: System detection and auto-routing
    const systemDetection = await detectCandidateSystems(service, text, organization_id)

    // If category detected and systems found
    if (systemDetection.category && systemDetection.connectedSystems.length > 0) {
      // Exactly one system → auto-route
      if (systemDetection.connectedSystems.length === 1) {
        const selectedSystem = systemDetection.connectedSystems[0]
        
        // Inject system into compiled intent automatically
        compiled.subject_candidates = [
          {
            subject_type: selectedSystem.type,
            subject_fingerprint: selectedSystem.id,
            subject_hash: computeSubjectHash(selectedSystem.type, selectedSystem.id),
          },
        ]
        
        // Update proposal with detected system
        proposal.systems = [selectedSystem.type]
        
        // Track autodetect success
        await recordGrowthEvent(service, organization_id, 'system_autodetect_success').catch(() => {})
      } else {
        // V12.4: Non-exposed orgs get V12.2 behavior (always picker); optional shadow
        if (!inV12_3) {
          if (shouldRunShadow(organization_id)) {
            const isDestructive = proposal.risk_level === 'high' || proposal.approval_mode === 'always_confirm'
            const pairedSessionId = request.headers.get('x-paired-session-id') || undefined
            const autofillResult = await getContextualAutofillSystem(
              supabase,
              organization_id,
              systemDetection.category,
              systemDetection.connectedSystems,
              isDestructive,
              pairedSessionId
            )
            recordShadowDecision(!!(autofillResult.systemId && autofillResult.confidenceScore >= 0.65))
          }
          await service.from('command_requests').update({
            status: 'system_selection_required',
            explanation: {
              what: 'Which system should I use?',
              systemOptions: systemDetection.connectedSystems.map((s) => ({
                id: s.id,
                displayName: s.displayName,
              })),
            },
            updated_at: now,
          }).eq('id', commandId)
          clearTimeout(timeoutId)
          return NextResponse.json({
            status: 'system_selection_required',
            command_id: commandId,
            message: 'Which system should I use?',
            systemOptions: systemDetection.connectedSystems.map((s) => ({
              id: s.id,
              displayName: s.displayName,
            })),
          })
        }
        // V12.3: Multiple systems → intelligent auto-select with override
        const isDestructive = proposal.risk_level === 'high' || proposal.approval_mode === 'always_confirm'
        
        // V12.3: Get paired session ID from headers (if available)
        const pairedSessionId = request.headers.get('x-paired-session-id') || undefined
        
        const autofillResult = await getContextualAutofillSystem(
          supabase,
          organization_id,
          systemDetection.category,
          systemDetection.connectedSystems,
          isDestructive,
          pairedSessionId
        )

        // V12.3: If confidence is high enough (≥0.65), auto-select silently
        if (autofillResult.systemId && autofillResult.confidenceScore >= 0.65) {
          const selectedSystem = systemDetection.connectedSystems.find((s) => s.id === autofillResult.systemId)!
          
          // Inject system into compiled intent automatically
          compiled.subject_candidates = [
            {
              subject_type: selectedSystem.type,
              subject_fingerprint: selectedSystem.id,
              subject_hash: computeSubjectHash(selectedSystem.type, selectedSystem.id),
            },
          ]
          
          // Update proposal with detected system
          proposal.systems = [selectedSystem.type]
          
          // Track autofill success
          await recordGrowthEvent(service, organization_id, 'system_autofill_success').catch(() => {})

          // Continue execution with override option available
          // (override will be attached to response if execution succeeds)
        } else {
          // Low confidence → show selection
          await service.from('command_requests').update({
            status: 'system_selection_required',
            explanation: {
              what: 'Which system should I use?',
              systemOptions: systemDetection.connectedSystems.map((s) => ({
                id: s.id,
                displayName: s.displayName,
              })),
            },
            updated_at: now,
          }).eq('id', commandId)
          clearTimeout(timeoutId)
          return NextResponse.json({
            status: 'system_selection_required',
            command_id: commandId,
            message: 'Which system should I use?',
            systemOptions: systemDetection.connectedSystems.map((s) => ({
              id: s.id,
              displayName: s.displayName,
            })),
          })
        }
      }
    }

    // If category detected but no systems connected
    if (systemDetection.category && systemDetection.connectedSystems.length === 0) {
      const connectOptions = getConnectOptionsForCategory(systemDetection.category)
      const suggestedProvider = connectOptions[0]?.type || 'stripe'
      
      const immediateAction = await createImmediateConnectApproval(service, organization_id, suggestedProvider)
      await service.from('command_requests').update({
        status: 'connect_required',
        approval_id: immediateAction.approvalId,
        explanation: {
          what: 'Connect a system so I can handle this.',
          connectOptions,
        },
        updated_at: now,
      }).eq('id', commandId)
      clearTimeout(timeoutId)
      return NextResponse.json({
        status: 'connect_required',
        command_id: commandId,
        approval_id: immediateAction.approvalId,
        message: 'Connect a system so I can handle this.',
        connectOptions,
        cta_url: immediateAction.ctaUrl,
        cta_text: 'Connect',
      })
    }
    
    // V9: Detect device type and available systems from headers
    const deviceType = detectDeviceType(request)
    const availableSystems = getAvailableSystems(request)
    
    // V9: Check org state (connectors, browser, runtime)
    const { data: connCheck } = await service
      .from('org_connections')
      .select('id')
      .eq('organization_id', organization_id)
      .eq('status', 'active')
      .limit(1)
    const { data: runtimeDevice } = await service
      .from('sidecar_device_registrations')
      .select('device_id')
      .eq('organization_id', organization_id)
      .eq('device_type', 'runtime_node')
      .is('revoked_at', null)
      .limit(1)
      .maybeSingle()
    const { data: browserDevice } = await service
      .from('sidecar_device_registrations')
      .select('device_id')
      .eq('organization_id', organization_id)
      .in('device_type', ['browser', 'chrome_extension', 'edge_extension', 'firefox_extension'])
      .is('revoked_at', null)
      .limit(1)
      .maybeSingle()
    
    const hasConnectors = (connCheck?.length ?? 0) > 0
    const hasRuntime = !!runtimeDevice
    const hasBrowser = !!browserDevice
    
    // Extract subject info
    let subjectType: string | null = null
    let subjectFingerprint: string | null = null
    let subjectHashVal: string | null = null
    if (compiled.subject_candidates.length > 0) {
      subjectType = compiled.subject_candidates[0].subject_type
      subjectFingerprint = compiled.subject_candidates[0].subject_fingerprint
      subjectHashVal = compiled.subject_candidates[0].subject_hash
    } else if (proposal.subject && 'type' in proposal.subject) {
      subjectType = proposal.subject.type
      subjectFingerprint = proposal.subject.fingerprint ?? null
      if (subjectType && subjectFingerprint) subjectHashVal = computeSubjectHash(subjectType, subjectFingerprint)
    }
    
    // V12.3: Global rate enforcement (per-org 10/min, per-IP 20/min)
    const rateCheck = checkGlobalCommandRate(request, organization_id)
    if (!rateCheck.allowed) {
      await service.from('command_requests').update({
        status: 'awaiting_approval',
        explanation: { what: rateCheck.message },
        updated_at: now,
      }).eq('id', commandId)
      clearTimeout(timeoutId)
      return NextResponse.json(sanitizeResponse({
        status: 'approval_required',
        command_id: commandId,
        message: rateCheck.message ?? "Processing is delayed. I'll handle this shortly.",
      }))
    }

    // V11: Check queue depth (load shock guard)
    const queueCheck = await checkQueueDepth(supabase, organization_id)
    if (!queueCheck.allowed) {
      await service.from('command_requests').update({
        status: 'awaiting_approval',
        approval_id: queueCheck.approvalId,
        explanation: { what: queueCheck.message },
        updated_at: now,
      }).eq('id', commandId)
      clearTimeout(timeoutId)
      return NextResponse.json({
        status: 'approval_required',
        command_id: commandId,
        approval_id: queueCheck.approvalId,
        message: queueCheck.message,
      })
    }
    
    // V11: First impression lock for new solo users
    const isNewSolo = await isNewSoloUser(supabase, organization_id)
    if (isNewSolo && !hasConnectors && compiled.subject_candidates.length > 0) {
      // Use first command shield to get best provider guess
      const { getFirstCommandShieldAction } = await import('@/lib/v10/onboarding-optimizer')
      const shieldAction = await getFirstCommandShieldAction(supabase, organization_id, text)
      if (shieldAction) {
        const immediateAction = await createImmediateConnectApproval(supabase, organization_id, shieldAction.provider)
        await service.from('command_requests').update({
          status: 'connect_required',
          approval_id: immediateAction.approvalId,
          explanation: { what: `Connect ${shieldAction.provider} to begin.`, cta_url: immediateAction.ctaUrl },
          updated_at: now,
        }).eq('id', commandId)
        clearTimeout(timeoutId)
        return NextResponse.json(sanitizeResponse({
          status: 'connect_required',
          command_id: commandId,
          approval_id: immediateAction.approvalId,
          message: 'Connect a system to begin.',
          cta_url: immediateAction.ctaUrl,
          cta_text: 'Connect',
          suggested_systems: ['billing', 'email', 'support', 'dev'],
        }))
      }
    }
    
    // V9: Plan task execution (deterministic pipeline)
    const orgState = {
      hasConnectors,
      hasBrowser,
      hasRuntime,
      deviceType,
      availableSystems,
    }
    
    let pipelineResult = await planTaskExecution(supabase, {
      text,
      compiledIntent: compiled,
      proposal,
      orgId: organization_id,
      orgState,
      commandId,
      subjectType,
      subjectFingerprint,
      subjectHash: subjectHashVal,
    })
    
    // V11: Assert valid outcome (dead-end prevention)
    pipelineResult = assertValidOutcome(pipelineResult)
    
    // V9: Handle pipeline outcomes
    if (pipelineResult.outcome === 'clarify') {
      await service.from('command_requests').update({
        status: 'awaiting_clarification',
        approval_id: pipelineResult.approval_id,
        explanation: { what: pipelineResult.message, questions: pipelineResult.questions },
        updated_at: now,
      }).eq('id', commandId)
      clearTimeout(timeoutId)
      return NextResponse.json({
        status: 'clarify',
        command_id: commandId,
        approval_id: pipelineResult.approval_id,
        message: pipelineResult.message,
        questions: pipelineResult.questions,
      })
    }
    
    if (pipelineResult.outcome === 'connect_required') {
      await service.from('command_requests').update({
        status: 'connect_required',
        approval_id: pipelineResult.approval_id,
        explanation: { what: pipelineResult.message, cta_url: pipelineResult.cta_url },
        updated_at: now,
      }).eq('id', commandId)
      clearTimeout(timeoutId)
      return NextResponse.json(sanitizeResponse({
        status: 'connect_required',
        command_id: commandId,
        approval_id: pipelineResult.approval_id,
        message: pipelineResult.message ?? 'Connect a system to begin.',
        cta_url: pipelineResult.cta_url,
        cta_text: pipelineResult.cta_text,
        suggested_systems: ['billing', 'email', 'support', 'dev'],
      }))
    }
    
    if (pipelineResult.outcome === 'continue_on_device') {
      await service.from('command_requests').update({
        status: 'continue_on_device',
        approval_id: pipelineResult.approval_id,
        explanation: { what: pipelineResult.message, resume_url: pipelineResult.resume_url, handoff_code: pipelineResult.handoff_code },
        updated_at: now,
      }).eq('id', commandId)
      clearTimeout(timeoutId)
      return NextResponse.json({
        status: 'continue_on_device',
        command_id: commandId,
        approval_id: pipelineResult.approval_id,
        message: pipelineResult.message,
        resume_url: pipelineResult.resume_url,
        handoff_code: pipelineResult.handoff_code,
      })
    }
    
    if (pipelineResult.outcome === 'approval_required') {
      await service.from('command_requests').update({
        status: 'awaiting_approval',
        approval_id: pipelineResult.approval_id,
        explanation: { what: pipelineResult.message },
        updated_at: now,
      }).eq('id', commandId)
      clearTimeout(timeoutId)
      return NextResponse.json({
        status: 'approval_required',
        command_id: commandId,
        approval_id: pipelineResult.approval_id,
        message: pipelineResult.message,
      })
    }
    
    // V8: First command guard for solo users (still check for first command metrics)
    const { data: existingCommands } = await service.from('command_requests').select('id').eq('organization_id', organization_id).limit(1)
    const isFirstCommand = !existingCommands || existingCommands.length === 0
    if (isFirstCommand) {
      await recordGrowthEvent(service, organization_id, 'first_command_started').catch(() => {})
    }

    // V9: If pipeline says "executed", proceed with plan generation
    if (pipelineResult.outcome === 'executed') {
      // Build operational state if we have subject
      let operational: Awaited<ReturnType<typeof buildOperationalState>> | null = null
      if (subjectType && subjectFingerprint) {
        try {
          operational = await buildOperationalState({ organizationId: organization_id, subjectType, subjectFingerprint })
        } catch {
          operational = null
        }
      }

      const { mode: guardianMode } = await getSystemProtocolMode()
      
      // V9: Still validate proposal for safety (guardian, budgets, kill switch)
      let runtimeNodeAvailable: boolean | undefined = undefined
      let repoDetected: boolean | undefined = undefined
      if (subjectType === DEV_WORKSPACE_SUBJECT_TYPE) {
        runtimeNodeAvailable = hasRuntime
        repoDetected = true // Stub: assume repo detected if dev_workspace
      }
      
      const validation = await validateProposal({
        proposal,
        orgId: organization_id,
        deviceId: browserDevice?.device_id ?? null,
        operationalState: operational,
        subjectHash: subjectHashVal,
        subjectType,
        subjectFingerprint,
        runtimeNodeAvailable,
        repoDetected,
      })

      if (validation.decision === 'blocked' || validation.decision === 'no_plan') {
        const reason = validation.blockingReasons[0]?.message ?? 'Cannot proceed.'
        await service.from('command_requests').update({ status: 'blocked', explanation: { what: reason }, updated_at: now }).eq('id', commandId)
        clearTimeout(timeoutId)
        return NextResponse.json({
          status: 'blocked',
          command_id: commandId,
          message: reason,
        })
      }

      if (validation.decision === 'awaiting_approval' || validation.decision === 'needs_user_action') {
        // V9: Track approval shown
        await recordGrowthEvent(service, organization_id, 'approval_created').catch(() => {})
        
        const approvalType = validation.approvalType ?? 'confirm_once'
        const what = validation.blockingReasons[0]?.message ?? 'Action required.'
        const { id: approval_id } = await createApprovalRequest(service, {
          organization_id,
          subject_type: subjectType ?? 'command',
          subject_fingerprint: subjectFingerprint ?? commandId,
          subject_hash: subjectHashVal ?? computeSubjectHash('command', commandId),
          approval_type: approvalType as 'confirm_once',
          requested_action_family: approvalType === 'allow_operator' ? 'allow_operator' : 'confirm_command',
          reason_code: 'command_approval',
          reason_statement: what.slice(0, 140),
          explanation: { what, why: 'Permission needed.', next: 'Approve in Action required.', responsibility: 'User' },
        })
        await service.from('command_requests').update({
          status: 'awaiting_approval',
          approval_id,
          explanation: { what, next: 'Approve in Action required.' },
          updated_at: now,
        }).eq('id', commandId)
        clearTimeout(timeoutId)
        return NextResponse.json({
          status: 'approval_required',
          command_id: commandId,
          approval_id,
          message: what,
        })
      }

      // V9: Proceed with execution plan generation
      if (validation.decision === 'proceed' && operational && subjectType && subjectFingerprint) {
      // V12.3: Circuit breaker — block execution if system circuit is open (only when in V12.3)
      if (inV12_3) {
        const circuitKey = `${organization_id}:${subjectType}`
        if (isCircuitOpen(circuitKey)) {
          await service.from('command_requests').update({
            status: 'awaiting_approval',
            explanation: { what: CIRCUIT_OPEN_MESSAGE },
            updated_at: now,
          }).eq('id', commandId)
          clearTimeout(timeoutId)
          return NextResponse.json(sanitizeResponse({
            status: 'approval_required',
            command_id: commandId,
            message: CIRCUIT_OPEN_MESSAGE,
          }))
        }
      }

      let executionEventId: string | null = null
      try {
        executionEventId = await createExecutionEvent({
          organizationId: organization_id,
          subjectType,
          subjectFingerprint,
          eventType: 'operator_command',
          finalityLevel: 'soft',
          confidence: 0.9,
          evidenceClassification: 'operational',
        })
      } catch {
        // Proceed without shareable ref if event creation fails
      }
      const connectionId = (connCheck?.[0] as { id: string } | undefined)?.id ?? null
      const deviceId = browserDevice?.device_id ?? (runtimeDevice as { device_id: string } | null)?.device_id ?? null
      const plan = await computeExecutionPlan({
        operational,
        guardianMode,
        organizationId: organization_id,
        connectionId,
        deviceId,
        runtimeNodeAvailable: hasRuntime ?? false,
        desiredEffect: proposal.steps[0] ? { actionKey: proposal.steps[0].actionKey, payload: proposal.steps[0].payload, nonDestructiveOnly: proposal.steps[0].nonDestructiveOnly } : undefined,
      })

      // V12.3: Fail-closed — execution only via safeExecute (guardian, circuit, proof)
      let routeResult: Awaited<ReturnType<typeof safeExecute>>
      try {
        routeResult = await safeExecute({
          organizationId: organization_id,
          subjectType,
          subjectFingerprint,
          executionEventId: executionEventId ?? undefined,
          plan,
          connectionId,
          deviceId,
        }, { circuitKey: `${organization_id}:${subjectType}` })
      } catch (err) {
        const { logFailClosed, FAIL_CLOSED_MESSAGE } = await import('@/lib/v12_3/fail-closed-guard')
        logFailClosed('route_execution_plan_threw', { category: systemDetection?.category, system: subjectType })
        await service.from('command_requests').update({
          status: 'blocked',
          explanation: { what: FAIL_CLOSED_MESSAGE },
          updated_at: now,
        }).eq('id', commandId)
        clearTimeout(timeoutId)
        return NextResponse.json(sanitizeResponse({
          status: 'approval_required',
          command_id: commandId,
          message: FAIL_CLOSED_MESSAGE,
        }))
      }
      const finalStatus = routeResult.routed ? 'executing' : 'completed'
      await service.from('command_requests').update({
        status: finalStatus,
        execution_event_id: executionEventId,
        explanation: { what: routeResult.routed ? 'Running.' : plan.reason ?? 'Done.' },
        updated_at: now,
      }).eq('id', commandId)
      
        // V9: Track first command outcome
        if (isFirstCommand) {
          if (finalStatus === 'completed' || routeResult.routed) {
            await recordGrowthEvent(service, organization_id, 'first_command_success').catch(() => {})
            await recordFirstCommandAttempt(supabase, organization_id, true).catch(() => {})
          } else {
            await recordFirstCommandAttempt(supabase, organization_id, false).catch(() => {})
          }
        }
        
        // V9: Track task executed
        await recordGrowthEvent(service, organization_id, 'task_executed').catch(() => {})
        
        // V12.2: Record system usage for memory
        if (systemDetection.category && systemDetection.connectedSystems.length > 0) {
          const usedSystem = systemDetection.connectedSystems.find((s) => 
            compiled.subject_candidates.some((c) => c.subject_fingerprint === s.id)
          )
          if (usedSystem) {
            await recordSystemUsage(
              supabase,
              organization_id,
              systemDetection.category,
              usedSystem.id,
              routeResult.routed || finalStatus === 'completed'
            ).catch(() => {})
          }
        }

        // V12.2: Attach override option if multiple systems available
        const overrideInfo: {
          system_override_available?: boolean
          override_options?: Array<{ id: string; displayName: string }>
        } = {}
        
        if (systemDetection.category && systemDetection.connectedSystems.length > 1) {
          const autofillResult = await getContextualAutofillSystem(
            supabase,
            organization_id,
            systemDetection.category,
            systemDetection.connectedSystems,
            false
          )
          if (autofillResult.overrideAvailable) {
            overrideInfo.system_override_available = true
            overrideInfo.override_options = autofillResult.overrideOptions
          }
        }

        clearTimeout(timeoutId)
        pushOutcome(organization_id, {
          status: 'completed',
          summary: routeResult.routed ? 'Handling it.' : 'No step needed.',
          at: new Date().toISOString(),
          ...(executionEventId ? { executionEventId } : {}),
        })
        return NextResponse.json({
          status: 'executed',
          command_id: commandId,
          message: routeResult.routed ? 'Handling it.' : 'No step needed.',
          execution_event_id: executionEventId,
          ...overrideInfo,
        })
      }
      
      // V9: If no operational state, return connect_required
      clearTimeout(timeoutId)
      await service.from('command_requests').update({ status: 'blocked', explanation: { what: 'Could not determine steps.' }, updated_at: now }).eq('id', commandId)
      return NextResponse.json({
        status: 'connect_required',
        command_id: commandId,
        message: 'Specify system or reference to continue.',
        cta_url: `/org/${organization_id}/integrations`,
        cta_text: 'Connect',
      })
    }
    
    // V9: Fallback (should not reach here if pipeline works correctly)
    clearTimeout(timeoutId)
    await service.from('command_requests').update({ status: 'blocked', explanation: { what: 'Could not determine steps.' }, updated_at: now }).eq('id', commandId)
    return NextResponse.json({
      status: 'blocked',
      command_id: commandId,
      message: 'Specify system or reference to continue.',
    })
  } catch (e) {
    clearTimeout(timeoutId)
    if (timeoutController.signal.aborted) {
      return NextResponse.json({ error: 'Request timed out. Please try again.', error_code: 'TIMEOUT' }, { status: 408 })
    }
    console.error('[OperatorCommand]', e)
    return NextResponse.json({ error: 'Command failed' }, { status: 500 })
  }
}
