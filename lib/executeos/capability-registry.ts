/**
 * Capability Registry with Strong Contracts
 * Phase 0: Foundation for all execution capabilities
 * 
 * Each capability must define:
 * - id, description, inputs/outputs schemas (zod)
 * - risk_level, requires (integrations/scopes)
 * - execute(), preview(), canExecute()
 * - idempotency key builder + dedupe rules
 * - audit() ledger entry format
 */

import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { emitEvent } from './engine'
import { logExecutionAction } from './audit'

export type RiskLevel = 'low' | 'medium' | 'high'
// Maps to audit RiskLevel: 'safe' | 'sensitive' | 'forbidden'
export function mapRiskLevelToAudit(risk: RiskLevel): 'safe' | 'sensitive' | 'forbidden' {
  switch (risk) {
    case 'low': return 'safe'
    case 'medium': return 'sensitive'
    case 'high': return 'forbidden'
  }
}
export type IntegrationRequirement = {
  provider: string // 'gmail', 'google_calendar', 'google_drive', 'browser', etc.
  scopes: string[] // OAuth scopes required
}

export interface CapabilityDefinition<TInput = any, TOutput = any> {
  // Identity
  id: string
  description: string // User-facing verb, e.g., "Send email", "Create calendar event"
  
  // Schema
  inputSchema: z.ZodSchema<TInput>
  outputSchema: z.ZodSchema<TOutput>
  
  // Risk & Requirements
  riskLevel: RiskLevel
  requires?: IntegrationRequirement[]
  
  // Phase 1: Side-effect marker
  sideEffect?: boolean // true if capability changes outside world (email.send, browser.submit, etc.)
  
  // Execution
  execute: (context: CapabilityExecutionContext, input: TInput) => Promise<TOutput>
  preview: (context: CapabilityExecutionContext, input: TInput) => Promise<ActionPreview>
  canExecute: (context: CapabilityExecutionContext, input: TInput) => Promise<CanExecuteResult>
  
  // Idempotency
  idempotencyKey: (context: CapabilityExecutionContext, input: TInput) => string
  dedupeWindow?: number // milliseconds, default 24 hours
  
  // Audit
  audit: (context: CapabilityExecutionContext, input: TInput, output: TOutput, error?: string) => Promise<AuditEntry>
}

export interface CapabilityExecutionContext {
  goalId: string
  runId: string
  userId: string
  stepId: string
  [key: string]: any
}

export interface ActionPreview {
  title: string
  description: string
  recipient?: string
  subject?: string
  content?: string
  url?: string
  fields?: Record<string, any>
  riskLevel: RiskLevel
  actionType: string // 'email', 'calendar', 'browser', 'file', etc.
  editable?: boolean // Can user edit before approval
}

export interface CanExecuteResult {
  allowed: boolean
  reason?: string
  requiresIntegration?: string
  integrationConnected?: boolean
  requiresUpgrade?: boolean
  planTier?: string
  capExceeded?: {
    type: 'email' | 'exec'
    current: number
    limit: number
  }
}

export interface AuditEntry {
  capabilityId: string
  actionType: 'capability_executed' | 'capability_failed' | 'capability_blocked'
  params: Record<string, any>
  result?: Record<string, any>
  error?: string
  riskLevel: RiskLevel
  executionTimeMs?: number
  idempotencyKey?: string
}

/**
 * Capability Registry
 * Central registry of all capabilities
 */
class CapabilityRegistry {
  private capabilities = new Map<string, CapabilityDefinition>()

  register<TInput, TOutput>(definition: CapabilityDefinition<TInput, TOutput>): void {
    this.capabilities.set(definition.id, definition)
  }

  get(id: string): CapabilityDefinition | undefined {
    return this.capabilities.get(id)
  }

  getAll(): CapabilityDefinition[] {
    return Array.from(this.capabilities.values())
  }

  list(): string[] {
    return Array.from(this.capabilities.keys())
  }
}

// Global registry instance
export const capabilityRegistry = new CapabilityRegistry()

/**
 * CapabilityRunner
 * Enforces canExecute(), risk gating, approvals, logging, retries, events
 */
export class CapabilityRunner {
  constructor(
    private context: CapabilityExecutionContext,
    private supabase: any
  ) {}

  /**
   * Run a capability with full enforcement
   */
  async run<TInput, TOutput>(
    capabilityId: string,
    input: TInput
  ): Promise<{
    success: boolean
    result?: TOutput
    error?: string
    blocked?: boolean
    requiresApproval?: boolean
    preview?: ActionPreview
    userActionRequired?: string
    upgradeRequired?: boolean
  }> {
    const capability = capabilityRegistry.get(capabilityId)
    if (!capability) {
      return {
        success: false,
        error: `Unknown capability: ${capabilityId}`,
      }
    }

    // PHASE 2: HARD EXECUTION LOCK
    // Check intent mode from run metadata
    const { data: run } = await this.supabase
      .from('execution_runs')
      .select('metadata')
      .eq('id', this.context.runId)
      .single()
    
    const intentMode = run?.metadata?.intentMode
    const routerOutput = run?.metadata?.routerOutput as any
    const isRealExecutionCapability = capabilityId.includes('email.send') || 
                                      capabilityId.includes('browser.submit') ||
                                      capabilityId.includes('browser.fillForm') ||
                                      capabilityId.includes('calendar.create') ||
                                      capabilityId.includes('messaging.send') ||
                                      capabilityId.includes('sms.send')
    
    if (intentMode && intentMode !== 'EXECUTE' && isRealExecutionCapability) {
      const { getExecutionBlockedMessage } = await import('./intent-gating')
      const blockedMessage = getExecutionBlockedMessage(intentMode)
      
      await emitEvent(this.context.runId, this.context.goalId, {
        kind: 'execution_paused',
        message: blockedMessage,
        data: {
          capabilityId,
          stepId: this.context.stepId,
          intentMode,
          blocked: true,
          reason: 'Intent mode does not allow execution',
        },
      })
      
      return {
        success: false,
        blocked: true,
        error: blockedMessage,
      }
    }

    // PHASE 6: EXECUTION GOVERNOR - Single source of truth for real-world action
    // Check Governor for all side-effect capabilities
    if (isRealExecutionCapability) {
      const { evaluateExecutionRequest, isSideEffectCapability, ExecutionBlockedByGovernor } = await import('./execution-governor')
      
      if (isSideEffectCapability(capabilityId)) {
        // Get intent text from run metadata or context
        const { data: runWithInput } = await this.supabase
          .from('execution_runs')
          .select('input_json, metadata')
          .eq('id', this.context.runId)
          .single()
        
        const intentText = runWithInput?.input_json?.intentText || 
                          runWithInput?.metadata?.intentText || 
                          routerOutput?.intentText || 
                          ''
        
        // Convert router output to canonical format
        const { toCanonicalRouterOutput } = await import('./types/adapters')
        const canonicalRouterOutput = routerOutput
          ? toCanonicalRouterOutput(routerOutput)
          : toCanonicalRouterOutput({
              mode: 'EXECUTE',
              domain: 'other',
              confidence: { score: 1, reasons: [] },
              reasoning: { short: 'Fixed goal execution' },
            })
        
        // Build execution context for Governor
        const execCtx = {
          intentText,
          routerOutput: canonicalRouterOutput,
          capability: capabilityId,
          inputs: input as Record<string, any>,
          goalId: this.context.goalId,
          runId: this.context.runId,
          userId: this.context.userId,
        }
        
        // Evaluate with Governor
        const evaluation = await evaluateExecutionRequest(execCtx)
        
        if (!evaluation.allowExecution) {
          // Execution blocked by Governor
          await emitEvent(this.context.runId, this.context.goalId, {
            kind: 'execution_paused',
            message: evaluation.reason || 'Execution not allowed by Execution Governor',
            data: {
              capabilityId,
              stepId: this.context.stepId,
              blocked: true,
              reason: evaluation.reason,
              governorDecision: evaluation, // Store for UI
            },
          })
          
          return {
            success: false,
            blocked: true,
            error: evaluation.reason || 'Execution blocked by Execution Governor',
          }
        }
        
        // If approval required, emit approval event
        if (evaluation.needsApproval && evaluation.preview) {
          await emitEvent(this.context.runId, this.context.goalId, {
            kind: 'assisted_execute_ready',
            message: evaluation.preview.summary || 'I need your approval to proceed',
            data: {
              stepId: this.context.stepId,
              capability: capabilityId,
              preview: evaluation.preview,
              executor: evaluation.canonicalActionType,
              userActionRequired: evaluation.preview.summary || 'Please approve this action',
              idempotencyKey: evaluation.idempotencyKey,
              governorDecision: evaluation, // Store for UI
            },
          })
          
          // Map Governor preview to ActionPreview format
          const actionPreview: ActionPreview = {
            title: evaluation.preview.title,
            description: evaluation.preview.summary,
            riskLevel: 'medium', // Default risk level
            actionType: evaluation.canonicalActionType?.toLowerCase().replace('_', '') || 'action',
          }
          
          // Extract additional fields from preview actions
          if (evaluation.preview.actions.length > 0) {
            // Try to extract recipient, subject, etc. from actions
            for (const action of evaluation.preview.actions) {
              if (action.includes('To:')) {
                actionPreview.recipient = action.replace('To:', '').trim()
              } else if (action.includes('Subject:')) {
                actionPreview.subject = action.replace('Subject:', '').trim()
              } else if (action.includes('URL:')) {
                actionPreview.url = action.replace('URL:', '').trim()
              }
            }
          }
          
          return {
            success: false,
            requiresApproval: true,
            preview: actionPreview,
            userActionRequired: evaluation.preview.summary || 'Please approve this action',
          }
        }
      }
    }

    // PHASE 5: Check capability against user rules (CRITICAL - rules override everything)
    if (this.context.userId) {
      try {
        const { checkCapabilityAgainstRules, handleViolation } = await import('./user-constitution-prod')
        const ruleCheck = await checkCapabilityAgainstRules(
          this.context.userId,
          capabilityId,
          input,
          routerOutput
        )
        
        if (!ruleCheck.passed && ruleCheck.shouldRollback) {
          // Handle violation with rollback and apology
          const violation = ruleCheck.violations[0]
          const handling = await handleViolation(this.context.userId, violation, {
            capabilityId,
            action: input,
            routerOutput,
          })
          
          await emitEvent(this.context.runId, this.context.goalId, {
            kind: 'execution_paused',
            message: handling.apologyMessage,
            data: {
              capabilityId,
              stepId: this.context.stepId,
              blocked: true,
              reason: `User rule violated: ${violation.ruleText}`,
              rollbackPerformed: handling.rollbackPerformed,
            },
          })
          
          return {
            success: false,
            blocked: true,
            error: handling.apologyMessage,
          }
        }
      } catch (error) {
        console.warn('Capability rule check failed:', error)
      }
    }

    // PHASE 6: REPUTATION GUARD - Final safety check before external actions
    if (isRealExecutionCapability) {
      const { checkReputationGuardLegacy, isThirdPartyAction, getBlockedActionMessage } = await import('./reputation-guard')
      
      if (isThirdPartyAction(capabilityId)) {
        const guardResult = await checkReputationGuardLegacy(capabilityId, this.context, routerOutput, input)
        
        if (!guardResult.allowed) {
          const blockedMessage = getBlockedActionMessage(guardResult)
          
          await emitEvent(this.context.runId, this.context.goalId, {
            kind: 'execution_paused',
            message: blockedMessage,
            data: {
              capabilityId,
              stepId: this.context.stepId,
              blocked: true,
              reason: guardResult.reason,
              userActionRequired: guardResult.userActionRequired,
              nextStep: guardResult.nextStep,
              blockedChecks: guardResult.blockedChecks,
            },
          })
          
          return {
            success: false,
            blocked: true,
            error: blockedMessage,
            userActionRequired: guardResult.userActionRequired,
          }
        }
      }
    }

    // 1. Validate input schema
    try {
      capability.inputSchema.parse(input)
    } catch (error: any) {
      return {
        success: false,
        error: `Invalid input: ${error.message}`,
      }
    }

    // 2. Check canExecute()
    const canExecute = await capability.canExecute(this.context, input)
    if (!canExecute.allowed) {
      // Emit blocked event
      await emitEvent(this.context.runId, this.context.goalId, {
        kind: 'execution_paused',
        message: canExecute.reason || `Cannot execute ${capability.description}`,
        data: {
          capabilityId,
          reason: canExecute.reason,
          requiresIntegration: canExecute.requiresIntegration,
          requiresUpgrade: canExecute.requiresUpgrade,
          capExceeded: canExecute.capExceeded,
        },
      })

      return {
        success: false,
        blocked: true,
        error: canExecute.reason,
      }
    }

    // PHASE 6: Record undoable action before execution
    let undoableActionId: string | null = null
    if (isRealExecutionCapability && this.context.userId) {
      try {
        const { recordUndoableAction } = await import('./retention-loop-prod')
        const undoable = await recordUndoableAction(
          this.context.userId,
          capabilityId,
          `${this.context.runId}_${this.context.stepId}`,
          `undo_${capabilityId}`,
          { capabilityId, input, context: this.context },
          24 // 24 hour undo window
        )
        undoableActionId = undoable.id
      } catch (error) {
        console.warn('Failed to record undoable action:', error)
      }
    }

    // 2.5. Check execution safety (do-not-contact, caps, bounce monitoring)
    // PHASE 3: EMAIL SEND KILL SWITCH - Global guard for email/messaging
    if (capabilityId === 'email.send' || capabilityId.includes('email.send') || capabilityId.includes('messaging.send') || capabilityId.includes('sms.send')) {
      // Get router output from run metadata
      const { data: run } = await this.supabase
        .from('execution_runs')
        .select('metadata')
        .eq('id', this.context.runId)
        .single()
      
      const routerOutput = run?.metadata?.routerOutput as any
      const intentMode = run?.metadata?.intentMode
      
      // PHASE 3: Require EXECUTE mode and explicit send intent
      if (intentMode !== 'EXECUTE') {
        const error = new Error('EXECUTION_BLOCKED_INTENT')
        ;(error as any).code = 'EXECUTION_BLOCKED_INTENT'
        ;(error as any).blocked = true
        
        await emitEvent(this.context.runId, this.context.goalId, {
          kind: 'execution_paused',
          message: 'I can write this. If you want me to send it, tell me who to send it to.',
          data: {
            capabilityId,
            stepId: this.context.stepId,
            blocked: true,
            reason: 'Intent mode is not EXECUTE',
            intentMode,
          },
        })
        
        return {
          success: false,
          blocked: true,
          error: 'I can write this. If you want me to send it, tell me who to send it to.',
        }
      }
      
      // Check for explicit send intent in router output
      const explicitSendIntent = routerOutput?.actionability === 'requires_external_action' && 
                                 routerOutput?.mode === 'EXECUTE'
      
      if (!explicitSendIntent) {
        const error = new Error('EXECUTION_BLOCKED_INTENT')
        ;(error as any).code = 'EXECUTION_BLOCKED_INTENT'
        ;(error as any).blocked = true
        
        await emitEvent(this.context.runId, this.context.goalId, {
          kind: 'execution_paused',
          message: 'I can write this. If you want me to send it, tell me who to send it to.',
          data: {
            capabilityId,
            stepId: this.context.stepId,
            blocked: true,
            reason: 'No explicit send intent detected',
          },
        })
        
        return {
          success: false,
          blocked: true,
          error: 'I can write this. If you want me to send it, tell me who to send it to.',
        }
      }
      
      // Check recipients present
      const emailInput = input as { to?: string; recipients?: string[] }
      const recipientsPresent = !!(emailInput.to || (emailInput.recipients && emailInput.recipients.length > 0))
      
      if (!recipientsPresent) {
        await emitEvent(this.context.runId, this.context.goalId, {
          kind: 'execution_paused',
          message: 'I can write this. If you want me to send it, tell me who to send it to.',
          data: {
            capabilityId,
            stepId: this.context.stepId,
            blocked: true,
            reason: 'No recipients specified',
          },
        })
        
        return {
          success: false,
          blocked: true,
          error: 'I can write this. If you want me to send it, tell me who to send it to.',
        }
      }
      
      // Continue with existing email safety check
      const { checkEmailSafety } = await import('./execution-safety')
      const safetyCheck = await checkEmailSafety(this.context.userId, emailInput.to || emailInput.recipients?.[0] || '')
      if (!safetyCheck.allowed) {
        await emitEvent(this.context.runId, this.context.goalId, {
          kind: 'execution_paused',
          message: safetyCheck.userActionRequired || safetyCheck.reason || 'I paused email sending for safety',
          data: {
            stepId: this.context.stepId,
            userActionRequired: safetyCheck.userActionRequired || safetyCheck.reason,
            metrics: safetyCheck.metrics,
          },
        })
        return {
          success: false,
          error: safetyCheck.reason,
          userActionRequired: safetyCheck.userActionRequired,
        }
      }
    } else if (capabilityId === 'sms.send') {
      const { checkSmsSafety } = await import('./execution-safety')
      const safetyCheck = await checkSmsSafety(this.context.userId)
      if (!safetyCheck.allowed) {
        await emitEvent(this.context.runId, this.context.goalId, {
          kind: 'execution_paused',
          message: safetyCheck.userActionRequired || safetyCheck.reason || 'I paused SMS sending for safety',
          data: {
            stepId: this.context.stepId,
            userActionRequired: safetyCheck.userActionRequired || safetyCheck.reason,
          },
        })
        return {
          success: false,
          error: safetyCheck.reason,
          userActionRequired: safetyCheck.userActionRequired,
        }
      }
    } else if (capabilityId.startsWith('web.')) {
      const { checkBrowserSafety } = await import('./execution-safety')
      const actionType = capabilityId.split('.')[1] as 'navigate' | 'click' | 'type' | 'extract' | 'submit_form' | 'download' | 'upload'
      const safetyCheck = await checkBrowserSafety(this.context.userId, actionType)
      if (!safetyCheck.allowed) {
        await emitEvent(this.context.runId, this.context.goalId, {
          kind: 'execution_paused',
          message: safetyCheck.userActionRequired || safetyCheck.reason || 'I paused this browser action for safety',
          data: {
            stepId: this.context.stepId,
            userActionRequired: safetyCheck.userActionRequired || safetyCheck.reason,
          },
        })
        return {
          success: false,
          error: safetyCheck.reason,
          userActionRequired: safetyCheck.userActionRequired,
        }
      }
      // Browser actions may require approval even if allowed
      if (safetyCheck.requiresApproval) {
        const preview = await capability.preview(this.context, input)
        await emitEvent(this.context.runId, this.context.goalId, {
          kind: 'assisted_execute_ready',
          message: `Approval required for ${capability.description}`,
          data: {
            capabilityId,
            stepId: this.context.stepId,
            preview,
            riskLevel: capability.riskLevel,
            actionType: preview.actionType,
          },
        })
        return {
          success: false,
          requiresApproval: true,
          preview,
        }
      }
    }

    // 3. Check risk level and approval requirements (with execution safety)
    const { requiresApproval: safetyRequiresApproval } = await import('./execution-safety')
    const approvalCheck = await safetyRequiresApproval(
      this.context.userId,
      capabilityId,
      capability.riskLevel
    )

    if (capability.riskLevel === 'high' || approvalCheck.requiresApproval) {
      // Generate preview for approval
      const preview = await capability.preview(this.context, input)
      
      // Emit approval request event
      await emitEvent(this.context.runId, this.context.goalId, {
        kind: 'assisted_execute_ready',
        message: `I need your approval before I ${capability.description.toLowerCase()}`,
        data: {
          capabilityId,
          stepId: this.context.stepId,
          preview,
          riskLevel: capability.riskLevel,
          actionType: preview.actionType,
          userActionRequired: `Review and approve: ${preview.title}`,
        },
      })

      return {
        success: false,
        requiresApproval: true,
        preview,
      }
    }

    // 4. Check idempotency (prevent duplicate execution)
    const idempotencyKey = capability.idempotencyKey(this.context, input)
    const dedupeWindow = capability.dedupeWindow || 24 * 60 * 60 * 1000 // 24 hours default

    const { data: existingExecution } = await this.supabase
      .from('execution_audit')
      .select('*')
      .eq('user_id', this.context.userId)
      .eq('capability', capabilityId)
      .eq('params->>idempotencyKey', idempotencyKey)
      .gte('created_at', new Date(Date.now() - dedupeWindow).toISOString())
      .single()

    if (existingExecution) {
      // Return existing result
      return {
        success: true,
        result: existingExecution.result as TOutput,
      }
    }

    // 5. Execute with retry logic
    const startTime = Date.now()
    let lastError: Error | null = null
    const maxRetries = capability.riskLevel === 'low' ? 3 : 1
    const retryDelays = [1000, 2000, 5000] // ms

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const result = await capability.execute(this.context, input)
        
        // Validate output schema
        capability.outputSchema.parse(result)

        const executionTimeMs = Date.now() - startTime

        // PHASE 5: Store action reversal metadata before audit
        if (this.context.userId) {
          try {
            const { assessReversibility, generateReversalInstructions, generateMitigationPlan, storeActionReversal } = await import('./action-reversal-engine')
            const reversibility = await assessReversibility({
              stepId: this.context.stepId,
              description: capability.description,
              requiredCapabilities: [capabilityId],
              executionMode: 'execute',
            })
            
            const reversalInstructions = reversibility !== 'irreversible' 
              ? await generateReversalInstructions({
                  stepId: this.context.stepId,
                  description: capability.description,
                  requiredCapabilities: [capabilityId],
                  executionMode: 'execute',
                  proof: result,
                }, reversibility)
              : undefined

            const mitigationPlan = reversibility === 'irreversible'
              ? await generateMitigationPlan({
                  stepId: this.context.stepId,
                  description: capability.description,
                  requiredCapabilities: [capabilityId],
                  executionMode: 'execute',
                  proof: result,
                })
              : undefined

            const actionId = `${this.context.goalId}_${this.context.stepId}_${Date.now()}`
            await storeActionReversal(
              this.context.userId,
              actionId,
              this.context.stepId,
              reversibility,
              reversalInstructions,
              mitigationPlan
            )
          } catch (error) {
            console.warn('Failed to store action reversal metadata:', error)
          }
        }

        // 6. Audit log
        const auditEntry = await capability.audit(this.context, input, result)
        await logExecutionAction({
          goalId: this.context.goalId,
          runId: this.context.runId,
          userId: this.context.userId,
          actionType: 'capability_executed',
          capability: capabilityId,
          params: { ...input, idempotencyKey } as any,
          result: result as any,
          riskLevel: mapRiskLevelToAudit(capability.riskLevel),
        })

        // 7. Emit success event
        await emitEvent(this.context.runId, this.context.goalId, {
          kind: 'plan_step_completed',
          message: `Executed: ${capability.description}`,
          data: {
            capabilityId,
            stepId: this.context.stepId,
            result,
            executionTimeMs,
          },
        })

        return {
          success: true,
          result,
        }
      } catch (error: any) {
        lastError = error

        // Retry with backoff if safe
        if (attempt < maxRetries && capability.riskLevel === 'low') {
          await new Promise(resolve => setTimeout(resolve, retryDelays[attempt]))
          continue
        }

        // Log failure
        await logExecutionAction({
          goalId: this.context.goalId,
          runId: this.context.runId,
          userId: this.context.userId,
          actionType: 'capability_failed',
          capability: capabilityId,
          params: { ...input, idempotencyKey } as any,
          result: { error: error.message },
          riskLevel: mapRiskLevelToAudit(capability.riskLevel),
        })

        // Emit error event with calm message
        let errorMessage = `I couldn't ${capability.description.toLowerCase()}`
        if (error.message.includes('expired') || error.message.includes('token')) {
          errorMessage = `I couldn't ${capability.description.toLowerCase()}. Your connection may have expired. Please reconnect.`
        } else if (error.message.includes('not connected') || error.message.includes('not found')) {
          errorMessage = `I couldn't ${capability.description.toLowerCase()}. The connection isn't set up. Connect it to continue.`
        } else {
          errorMessage = `I couldn't ${capability.description.toLowerCase()}. I'll try again in a moment.`
        }

        await emitEvent(this.context.runId, this.context.goalId, {
          kind: 'error',
          message: errorMessage,
          data: {
            capabilityId,
            stepId: this.context.stepId,
            error: error.message,
            attempt: attempt + 1,
            userActionRequired: errorMessage,
          },
        })

        return {
          success: false,
          error: error.message || 'Execution failed',
        }
      }
    }

    return {
      success: false,
      error: lastError?.message || 'Execution failed after retries',
    }
  }

  /**
   * Get preview for a capability (for approvals)
   */
  async preview<TInput>(
    capabilityId: string,
    input: TInput
  ): Promise<ActionPreview | null> {
    const capability = capabilityRegistry.get(capabilityId)
    if (!capability) {
      return null
    }

    try {
      capability.inputSchema.parse(input)
      return await capability.preview(this.context, input)
    } catch {
      return null
    }
  }
}

/**
 * Helper to create a capability definition
 */
export function defineCapability<TInput, TOutput>(definition: CapabilityDefinition<TInput, TOutput>): CapabilityDefinition<TInput, TOutput> {
  capabilityRegistry.register(definition)
  return definition
}
