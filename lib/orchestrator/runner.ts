// Orchestrator Runner: Auto-execute safe actions, queue sensitive ones
import { createServiceClient } from '@/lib/supabase/service'
import { PolicyEngine, type ActionContext } from '@/lib/policy/engine'
import { ConfidenceCalculator } from '@/lib/policy/confidence'
import { createLogger } from '@/lib/observability/logger'
import { trackMetric } from '@/lib/observability/metrics'
import { InboxAgent } from '@/lib/agents/inbox-agent'
import { SchedulerAgent } from '@/lib/agents/scheduler-agent'
import { WorkAgent } from '@/lib/agents/work-agent'
import { generateEmailReplyDedupeKey, generateCalendarResponseDedupeKey, normalizeContentForDedupe } from '@/lib/utils/dedupe-keys'
import { acquireLock, releaseLock, withLock } from '@/lib/utils/locks'
import type { IdentityProfile } from '@/types/database'

export interface OrchestratorResult {
  executed: number
  queued: number
  blocked: number
  errors: string[]
  exceededBudget?: boolean
  requiresUpgrade?: boolean
  budgetLimits?: {
    maxActions: number
    maxSends: number
  }
  limitInfo?: {
    runsToday?: number
    maxRuns?: number
  }
  runId?: string // Correlation ID for this run
}

export class OrchestratorRunner {
  private supabase = createServiceClient()
  private logger: ReturnType<typeof createLogger>
  private policyEngine: PolicyEngine

  constructor(
    private userId: string,
    private identity: IdentityProfile,
    correlationId?: string
  ) {
    this.logger = createLogger(undefined, userId)
    this.policyEngine = new PolicyEngine(identity, userId) // Pass userId for confidence calculation
  }

  async run(options?: { maxActionsPerRun?: number; maxSendsPerRun?: number }): Promise<OrchestratorResult> {
    // Generate unique run_id for correlation
    const runId = this.logger.getCorrelationId() || `run_${Date.now()}_${Math.random().toString(36).substring(7)}`
    const startedAt = new Date().toISOString()

    await this.logger.info('Orchestrator run started', { userId: this.userId, runId })

    // Execution budget limits (guardrails against runaway execution)
    const maxActionsPerRun = options?.maxActionsPerRun ?? 25
    const maxSendsPerRun = options?.maxSendsPerRun ?? 10

    // Create run summary record (status: running)
    const { data: runSummary } = await this.supabase
      .from('orchestrator_runs')
      .insert({
        user_id: this.userId,
        run_id: runId,
        started_at: startedAt,
        status: 'running',
        max_actions_per_run: maxActionsPerRun,
        max_sends_per_run: maxSendsPerRun,
        metadata: { correlationId: this.logger.getCorrelationId() },
      })
      .select()
      .single()

    // Acquire lock to prevent concurrent orchestrator runs
    const lockResult = await acquireLock(this.userId, 'orchestrator', this.userId, { ttlSeconds: 600 })
    if (!lockResult.acquired) {
      await this.logger.warn('Orchestrator run blocked: lock already acquired', { userId: this.userId })
      
      // Update run summary as blocked
      if (runSummary?.id) {
        await this.supabase
          .from('orchestrator_runs')
          .update({
            status: 'failed',
            finished_at: new Date().toISOString(),
            provider_errors: [{ error: 'Lock already acquired', timestamp: new Date().toISOString() }],
          })
          .eq('id', runSummary.id)
      }

      return {
        executed: 0,
        queued: 0,
        blocked: 0,
        errors: ['Orchestrator is already running for this user'],
        budgetLimits: { maxActions: maxActionsPerRun, maxSends: maxSendsPerRun },
        runId,
      }
    }

    const lockId = lockResult.lockId!
    let actionsCreated = 0
    let actionsExecuted = 0
    let actionsFailed = 0
    let actionsNeedsUser = 0
    let actionsBlocked = 0
    let externalSends = 0
    const providerErrors: Array<{ error: string; timestamp: string; source?: string }> = []

    const result: OrchestratorResult = {
      executed: 0,
      queued: 0,
      blocked: 0,
      errors: [],
      exceededBudget: false,
      budgetLimits: { maxActions: maxActionsPerRun, maxSends: maxSendsPerRun },
      runId,
    }

    try {
      // Process messages (with budget tracking)
      const messageResult = await this.processMessages(maxActionsPerRun, maxSendsPerRun, actionsCreated, externalSends)
      result.executed += messageResult.executed
      result.queued += messageResult.queued
      result.blocked += messageResult.blocked
      result.errors.push(...(messageResult.errors || []))
      actionsCreated += messageResult.actionsCreated || 0
      externalSends += messageResult.externalSends || 0
      
      // Track provider errors from message processing
      if (messageResult.providerErrors) {
        providerErrors.push(...messageResult.providerErrors)
      }
      
      if (messageResult.exceededBudget) {
        result.exceededBudget = true
        result.errors.push(`Budget exceeded: ${actionsCreated} actions, ${externalSends} sends`)
        await this.logger.warn('Orchestrator budget exceeded in messages', { actionsCreated, externalSends })
      }

      // Only continue if budget not exceeded
      if (!result.exceededBudget) {
        // Process calendar events (with budget tracking)
        const calendarResult = await this.processCalendarEvents(maxActionsPerRun, maxSendsPerRun, actionsCreated, externalSends)
        result.executed += calendarResult.executed
        result.queued += calendarResult.queued
        result.blocked += calendarResult.blocked
        result.errors.push(...(calendarResult.errors || []))
        actionsCreated += calendarResult.actionsCreated || 0
        externalSends += calendarResult.externalSends || 0
        
        // Track provider errors from calendar processing
        if (calendarResult.providerErrors) {
          providerErrors.push(...calendarResult.providerErrors)
        }
        
        if (calendarResult.exceededBudget) {
          result.exceededBudget = true
          result.errors.push(`Budget exceeded: ${actionsCreated} actions, ${externalSends} sends`)
          await this.logger.warn('Orchestrator budget exceeded in calendar', { actionsCreated, externalSends })
        }
      }

      // Process tasks (informational only, doesn't send externally)
      const taskResult = await this.processTasks()
      result.executed += taskResult.executed
      result.queued += taskResult.queued
      result.blocked += taskResult.blocked

      // Count actions by status for summary
      actionsExecuted = result.executed
      actionsNeedsUser = result.queued
      actionsBlocked = result.blocked

      const finishedAt = new Date().toISOString()
      const finalStatus = result.exceededBudget ? 'exceeded_budget' : 'completed'

      await this.logger.info('Orchestrator run completed', {
        executed: result.executed,
        queued: result.queued,
        blocked: result.blocked,
        runId,
      })

      // Update run summary with final stats
      if (runSummary?.id) {
        await this.supabase
          .from('orchestrator_runs')
          .update({
            finished_at: finishedAt,
            status: finalStatus,
            actions_created: actionsCreated,
            actions_executed: actionsExecuted,
            actions_failed: actionsFailed,
            actions_needs_user: actionsNeedsUser,
            actions_blocked: actionsBlocked,
            provider_errors: providerErrors.length > 0 ? providerErrors : [],
            metadata: {
              correlationId: this.logger.getCorrelationId(),
              exceededBudget: result.exceededBudget,
              errors: result.errors,
            },
          })
          .eq('id', runSummary.id)
      }

      await trackMetric('orchestrator_run', 'success', {
        userId: this.userId,
        metadata: result,
      })
    } catch (error: any) {
      result.errors.push(error.message)
      providerErrors.push({
        error: error.message,
        timestamp: new Date().toISOString(),
        source: 'orchestrator',
      })

      await this.logger.error('Orchestrator run failed', { error: error.message, runId })

      // Update run summary as failed
      if (runSummary?.id) {
        await this.supabase
          .from('orchestrator_runs')
          .update({
            finished_at: new Date().toISOString(),
            status: 'failed',
            actions_created: actionsCreated,
            actions_executed: actionsExecuted,
            actions_failed: actionsFailed + 1,
            actions_needs_user: actionsNeedsUser,
            actions_blocked: actionsBlocked,
            provider_errors: providerErrors,
            metadata: {
              correlationId: this.logger.getCorrelationId(),
              error: error.message,
            },
          })
          .eq('id', runSummary.id)
      }

      await trackMetric('orchestrator_run', 'failure', {
        userId: this.userId,
        errorMessage: error.message,
      })
    } finally {
      // Always release lock
      await releaseLock(lockId).catch(() => {})
    }

    return result
  }

  private async processMessages(
    maxActions: number,
    maxSends: number,
    currentActions: number,
    currentSends: number
  ): Promise<{ 
    executed: number
    queued: number
    blocked: number
    actionsCreated?: number
    externalSends?: number
    exceededBudget?: boolean
    errors?: string[]
    providerErrors?: Array<{ error: string; timestamp: string; source?: string }>
  }> {
    const result = { 
      executed: 0, 
      queued: 0, 
      blocked: 0, 
      actionsCreated: 0, 
      externalSends: 0, 
      exceededBudget: false,
      errors: [] as string[],
      providerErrors: [] as Array<{ error: string; timestamp: string; source?: string }>,
    }

    // Get messages with draft replies that haven't been sent
    const { data: messages } = await this.supabase
      .from('messages')
      .select('*')
      .eq('user_id', this.userId)
      .eq('classification', 'reply')
      .not('draft_reply', 'is', null)
      .eq('status', 'read')
      .limit(20)

    if (!messages) return result

    const inboxAgent = new InboxAgent({ userId: this.userId, identity: this.identity })

    for (const message of messages) {
      // Check budget before processing more actions
      if (currentActions + result.actionsCreated >= maxActions) {
        result.exceededBudget = true
        await this.logger.warn('Max actions per run exceeded', { maxActions, currentActions, actionsCreated: result.actionsCreated })
        break
      }

      const context: ActionContext = {
        actionType: 'email_reply',
        agentName: 'InboxAgent',
        content: message.draft_reply || '',
        subject: message.subject || '',
        senderEmail: message.sender_email || '',
        metadata: { messageId: message.id },
      }

      const decision = await this.policyEngine.evaluateAction(context)

      // Determine if should execute based on confidence (execute-first)
      const shouldExecute = decision.executionMode === 'auto' && decision.confidenceScore >= 0.5

      // Generate dedupe key for idempotency
      const normalizedIntent = normalizeContentForDedupe(message.draft_reply || '')
      const dedupeKey = generateEmailReplyDedupeKey({
        userId: this.userId,
        threadId: message.thread_id || message.id,
        normalizedReplyIntent: normalizedIntent,
      })

      // Check if action already exists with this dedupe key (idempotency check)
      const { data: existingAction } = await this.supabase
        .from('agent_actions')
        .select('id, status')
        .eq('user_id', this.userId)
        .eq('dedupe_key', dedupeKey)
        .single()

      if (existingAction) {
        // Action already exists, skip creating duplicate
        if (existingAction.status === 'completed') {
          result.executed++ // Already executed
        } else if (existingAction.status === 'needs_user') {
          result.queued++ // Still queued
        }
        continue // Skip to next message
      }

      // Generate user-visible summary (execution-first language, no "draft")
      const summary = `Handled message from ${message.sender_name || message.sender_email || 'sender'}`
      const why = decision.confidenceScore >= 0.8
        ? `Completed automatically: ${decision.explanation}`
        : decision.confidenceScore >= 0.5
        ? `Executed with notification: ${decision.explanation}`
        : `Needs your review: ${decision.explanation}`

      // Log action with confidence and dedupe key
      const { data: action, error: insertError } = await this.supabase.from('agent_actions').insert({
        user_id: this.userId,
        agent_name: 'InboxAgent',
        action_type: 'email_reply',
        resource_type: 'message',
        resource_id: message.id,
        explanation: decision.explanation,
        status: shouldExecute ? 'running' : 'needs_user',
        correlation_id: this.logger.getCorrelationId(),
        user_visible_summary: summary,
        user_visible_why: why,
        risk_level: decision.riskLevel,
        confidence_score: decision.confidenceScore,
        confidence_reason: decision.confidenceReason,
        undo_possible: true, // Email replies can potentially be retracted
        dedupe_key: dedupeKey,
        risk_reason_code: decision.riskReasonCode, // Store deterministic risk reason code
        input_data: { messageId: message.id, draftReply: message.draft_reply },
        output_data: { riskLevel: decision.riskLevel, executionMode: decision.executionMode, confidenceScore: decision.confidenceScore, riskReasonCode: decision.riskReasonCode },
      }).select().single()

      // Handle unique constraint violation (race condition)
      if (insertError && insertError.code === '23505') {
        // Duplicate dedupe key - action was created by another concurrent run
        await this.logger.warn('Duplicate action prevented by dedupe key', { dedupeKey, messageId: message.id })
        continue
      }

      if (!action) {
        await this.logger.error('Failed to create action', { error: insertError, messageId: message.id })
        continue
      }

      result.actionsCreated++

      if (shouldExecute) {
        // Check send budget before executing external send
        if (currentSends + result.externalSends >= maxSends) {
          result.exceededBudget = true
          await this.logger.warn('Max external sends per run exceeded', { maxSends, currentSends, externalSends: result.externalSends })
          // Update action status to needs_user instead of executing
          await this.supabase.from('agent_actions')
            .update({ status: 'needs_user', user_visible_why: 'Execution budget exceeded - queued for later processing' })
            .eq('id', action.id)
          result.queued++
          continue
        }
        try {
          // Execute via Gmail API
          const response = await fetch(`${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/gmail/send`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              messageId: message.id,
              reply: message.draft_reply,
            }),
          })

          if (response.ok) {
            result.executed++
            result.externalSends++ // Count external send
            await this.logger.info('Email executed immediately', { messageId: message.id, confidenceScore: decision.confidenceScore })
            
            // Update action status to completed (move directly to DONE)
            if (action?.id) {
              await this.supabase.from('agent_actions')
                .update({ status: 'completed' })
                .eq('id', action.id)
            }

            // Record successful execution for learning
            const confidenceCalc = new ConfidenceCalculator(this.userId)
            await confidenceCalc.recordFeedback(action?.id || '', true, {
              action_type: 'email_reply',
              sender_email: message.sender_email,
            })
          } else {
            result.queued++
            // Update action status to needs_user if execution failed
            if (action?.id) {
              await this.supabase.from('agent_actions')
                .update({ status: 'needs_user' })
                .eq('id', action.id)
            }
          }
        } catch (error: any) {
          const errorMessage = error.message || 'Unknown error'
          result.errors?.push(`Failed to send email: ${errorMessage}`)
          result.providerErrors?.push({
            error: `Gmail send failed: ${errorMessage}`,
            timestamp: new Date().toISOString(),
            source: 'gmail',
          })
          result.queued++
          if (action?.id) {
            await this.supabase.from('agent_actions')
              .update({ status: 'needs_user' })
              .eq('id', action.id)
          }
        }
      } else if (decision.executionMode === 'needs_approval' || decision.confidenceScore < 0.5) {
        result.queued++
      } else {
        result.blocked++
      }
    }

    return result
  }

  private async processCalendarEvents(
    maxActions: number,
    maxSends: number,
    currentActions: number,
    currentSends: number
  ): Promise<{ 
    executed: number
    queued: number
    blocked: number
    actionsCreated?: number
    externalSends?: number
    exceededBudget?: boolean
    errors?: string[]
    providerErrors?: Array<{ error: string; timestamp: string; source?: string }>
  }> {
    const result = { 
      executed: 0, 
      queued: 0, 
      blocked: 0, 
      actionsCreated: 0, 
      externalSends: 0, 
      exceededBudget: false,
      errors: [] as string[],
      providerErrors: [] as Array<{ error: string; timestamp: string; source?: string }>,
    }

    // Get pending calendar events
    const { data: events } = await this.supabase
      .from('calendar_events')
      .select('*')
      .eq('user_id', this.userId)
      .eq('status', 'pending')
      .not('agent_decision', 'is', null)
      .limit(20)

    if (!events) return result

    for (const event of events) {
      // Check budget before processing more actions
      if (currentActions + result.actionsCreated >= maxActions) {
        result.exceededBudget = true
        await this.logger.warn('Max actions per run exceeded', { maxActions, currentActions, actionsCreated: result.actionsCreated })
        break
      }

      const context: ActionContext = {
        actionType: 'calendar_respond',
        agentName: 'SchedulerAgent',
        description: event.description || '',
        subject: event.title,
        metadata: { eventId: event.id, decision: event.agent_decision },
      }

      const decision = await this.policyEngine.evaluateAction(context)

      // Use confidence-based execution (execute-first)
      const shouldExecute = decision.executionMode === 'auto' && decision.confidenceScore >= 0.5 && event.agent_decision === 'accept'

      // Generate dedupe key for idempotency
      const responseStatus = event.agent_decision === 'accept' ? 'accept' : event.agent_decision === 'reject' ? 'decline' : 'tentative'
      const dedupeKey = generateCalendarResponseDedupeKey({
        userId: this.userId,
        eventId: event.id,
        responseStatus: responseStatus as 'accept' | 'decline' | 'tentative',
      })

      // Check if action already exists with this dedupe key (idempotency check)
      const { data: existingAction } = await this.supabase
        .from('agent_actions')
        .select('id, status')
        .eq('user_id', this.userId)
        .eq('dedupe_key', dedupeKey)
        .single()

      if (existingAction) {
        // Action already exists, skip creating duplicate
        if (existingAction.status === 'completed') {
          result.executed++ // Already executed
        } else if (existingAction.status === 'needs_user') {
          result.queued++ // Still queued
        }
        continue // Skip to next event
      }

      // Log action with confidence
      const summary = `Handled meeting "${event.title}"`
      const why = decision.confidenceScore >= 0.8
        ? `Accepted automatically: ${decision.explanation}`
        : decision.confidenceScore >= 0.5
        ? `Executed with notification: ${decision.explanation}`
        : `Needs your review: ${decision.explanation}`

      const { data: action, error: insertError } = await this.supabase.from('agent_actions').insert({
        user_id: this.userId,
        agent_name: 'SchedulerAgent',
        action_type: 'calendar_respond',
        resource_type: 'calendar_event',
        resource_id: event.id,
        explanation: decision.explanation,
        status: shouldExecute ? 'running' : 'needs_user',
        correlation_id: this.logger.getCorrelationId(),
        user_visible_summary: summary,
        user_visible_why: why,
        risk_level: decision.riskLevel,
        confidence_score: decision.confidenceScore,
        confidence_reason: decision.confidenceReason,
        undo_possible: true, // Calendar responses can potentially be changed
        dedupe_key: dedupeKey,
        risk_reason_code: decision.riskReasonCode, // Store deterministic risk reason code
        input_data: { eventId: event.id, decision: event.agent_decision },
        output_data: { decision, confidenceScore: decision.confidenceScore, riskReasonCode: decision.riskReasonCode },
      }).select().single()

      // Handle unique constraint violation (race condition)
      if (insertError && insertError.code === '23505') {
        // Duplicate dedupe key - action was created by another concurrent run
        await this.logger.warn('Duplicate action prevented by dedupe key', { dedupeKey, eventId: event.id })
        continue
      }

      if (!action) {
        await this.logger.error('Failed to create action', { error: insertError, eventId: event.id })
        continue
      }

      result.actionsCreated++

      if (shouldExecute) {
        // Check send budget before executing external send
        if (currentSends + result.externalSends >= maxSends) {
          result.exceededBudget = true
          await this.logger.warn('Max external sends per run exceeded', { maxSends, currentSends, externalSends: result.externalSends })
          // Update action status to needs_user instead of executing
          await this.supabase.from('agent_actions')
            .update({ status: 'needs_user', user_visible_why: 'Execution budget exceeded - queued for later processing' })
            .eq('id', action.id)
          result.queued++
          continue
        }
        try {
          const response = await fetch(`${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/calendar/respond`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              eventId: event.id,
              decision: 'accept',
            }),
          })

          if (response.ok) {
            result.executed++
            result.externalSends++ // Count external send
            // Update to completed
            if (action?.id) {
              await this.supabase.from('agent_actions')
                .update({ status: 'completed' })
                .eq('id', action.id)
            }

            // Record positive feedback
            const confidenceCalc = new ConfidenceCalculator(this.userId)
            await confidenceCalc.recordFeedback(action?.id || '', true, {
              action_type: 'calendar_respond',
              decision: event.agent_decision,
            })
          } else {
            result.queued++
            const errorText = await response.text().catch(() => 'Unknown error')
            result.errors?.push(`Failed to respond to calendar event: ${errorText}`)
            result.providerErrors?.push({
              error: `Calendar respond failed: ${response.status} ${errorText}`,
              timestamp: new Date().toISOString(),
              source: 'calendar',
            })
            if (action?.id) {
              await this.supabase.from('agent_actions')
                .update({ status: 'needs_user' })
                .eq('id', action.id)
            }
          }
        } catch (error: any) {
          const errorMessage = error.message || 'Unknown error'
          result.errors?.push(`Failed to respond to calendar event: ${errorMessage}`)
          result.providerErrors?.push({
            error: `Calendar respond failed: ${errorMessage}`,
            timestamp: new Date().toISOString(),
            source: 'calendar',
          })
          result.queued++
          if (action?.id) {
            await this.supabase.from('agent_actions')
              .update({ status: 'needs_user' })
              .eq('id', action.id)
          }
        }
      } else if (decision.executionMode === 'needs_approval' || decision.confidenceScore < 0.5) {
        result.queued++
      } else {
        result.blocked++
      }
    }

    return result
  }

  private async processTasks(): Promise<{ executed: number; queued: number; blocked: number }> {
    // Tasks are generally lower priority and don't auto-execute
    // They need human approval or are informational
    return { executed: 0, queued: 0, blocked: 0 }
  }
}
