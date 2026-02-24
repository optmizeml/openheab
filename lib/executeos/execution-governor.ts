/**
 * Execution Governor
 * 
 * THE SINGLE SOURCE OF TRUTH FOR REAL-WORLD ACTION
 * 
 * This is the ONLY module allowed to cause real-world action.
 * Everything else: analyzes, proposes, prepares, simulates, suggests.
 * 
 * Contract:
 * 1. Explicit Intent - user must clearly indicate execution
 * 2. Canonical Task Shape - maps to finite set of actions
 * 3. Deterministic Inputs - no inference, all required fields present
 * 4. Final Human-Readable Preview - shown before execution
 * 5. Single Executor - exactly one executor runs per action
 */

import { RouterOutputCanonical, Mode } from './types/canonical'
import { hasPermission, requestConsent, PermissionScope } from './permission-engine'
import { checkReputationGuard as checkReputationGuardNew, recordActionUsage } from './reputation-guard'
import { checkUsageAllowed, getCostPreview } from '@/lib/billing/usage-governor'
import { createClient } from '@/lib/supabase/server'

export type CanonicalActionType =
  | 'WRITE'
  | 'RESEARCH'
  | 'PLAN'
  | 'SEND_EMAIL'
  | 'POST_SOCIAL'
  | 'BOOK_CALENDAR'
  | 'BROWSER_ACTION'
  | 'API_ACTION'
  | 'FILE_ACTION'

/** Per-run caps (Phase 6): server-enforced to prevent runaway loops */
export interface RunCaps {
  maxBrowserSteps?: number
  maxEmailsPerRun?: number
  maxCalendarPerRun?: number
  maxRetries?: number
  browserSteps?: number
  emailsSent?: number
  calendarMutations?: number
  retriesUsed?: number
}

export interface ExecutionContext {
  intentText: string
  routerOutput: RouterOutputCanonical
  capability?: string
  inputs: Record<string, any>
  goalId?: string
  runId?: string
  userId?: string
  executionEnabled?: boolean // Phase 1: Allow disabling execution (demo mode)
  /** Phase 6: Per-run caps; when exceeded, execution is blocked */
  runCaps?: RunCaps
}

export interface ExecutionEvaluation {
  allowExecution: boolean
  canonicalActionType: CanonicalActionType | null
  requiredInputsMissing: string[]
  needsApproval: boolean
  preview: {
    title: string
    summary: string
    actions: string[]
  } | null
  reason: string
  idempotencyKey?: string
  canonicalIntentPhrase?: string // Phase 1: e.g., "write_script", "send_email"
  // PHASE 3: Additional checks
  nextCTA?: string // Next action for user (e.g., "Connect Gmail", "Approve action")
  blockedChecks?: string[] // Which checks failed
  requiredIntegrations?: string[] // Missing integrations
  capsExceeded?: {
    type: 'email' | 'sms' | 'browser' | 'actions'
    current: number
    limit: number
  }
}

/**
 * Side-effect capabilities that MUST go through Governor
 */
export const SIDE_EFFECT_CAPABILITIES = [
  'email.send',
  'browser.submit',
  'browser.fillForm',
  'calendar.create',
  'calendar.schedule',
  'messaging.send',
  'sms.send',
  'slack.send',
  'notion.update',
  'sheets.write',
  'webhook.send',
] as const

export type SideEffectCapability = typeof SIDE_EFFECT_CAPABILITIES[number]

/**
 * Check if a capability has side effects
 */
export function isSideEffectCapability(capability: string): boolean {
  return SIDE_EFFECT_CAPABILITIES.some(sec => capability.includes(sec))
}

/**
 * Execution Governor
 * 
 * HARD BLOCK: Cannot be overridden (except admin override in dev mode)
 */
export class ExecutionGovernor {
  private static instance: ExecutionGovernor
  private adminOverrideEnabled: boolean = false

  private constructor() {
    // Singleton pattern
  }

  static getInstance(): ExecutionGovernor {
    if (!ExecutionGovernor.instance) {
      ExecutionGovernor.instance = new ExecutionGovernor()
    }
    return ExecutionGovernor.instance
  }

  /**
   * Enable admin override (dev mode only)
   */
  enableAdminOverride(): void {
    if (process.env.NODE_ENV === 'development') {
      this.adminOverrideEnabled = true
    }
  }

  /**
   * Disable admin override
   */
  disableAdminOverride(): void {
    this.adminOverrideEnabled = false
  }

  /**
   * Evaluate execution request
   * 
   * This is the ONLY function that can approve execution.
   * 
   * Phase 1: Input includes executionEnabled flag for demo mode
   */
  async evaluateExecutionRequest(ctx: ExecutionContext): Promise<ExecutionEvaluation> {
    const mode = ctx.routerOutput.mode as Mode
    const executionEnabled = ctx.executionEnabled !== false // Default to true if not specified

    // Rule 0: If execution disabled (demo mode), still evaluate but block actual execution
    if (!executionEnabled) {
      // In demo mode, we still want to show what WOULD happen
      // But we'll set allowExecution=false at the end if it would execute
    }

    // Rule 1: THINK/PREPARE must never reach any executor
    if (mode === 'THINK' || mode === 'PREPARE') {
      const intentPhrase = this.generateCanonicalIntentPhrase(ctx.intentText, mode === 'THINK' ? 'WRITE' : 'PLAN')
      return {
        allowExecution: false,
        canonicalActionType: mode === 'THINK' ? 'WRITE' : 'PLAN',
        requiredInputsMissing: [],
        needsApproval: false,
        preview: null,
        reason: `${mode} mode cannot execute. Use THINK for content, PREPARE for planning.`,
        canonicalIntentPhrase: intentPhrase,
      }
    }

    // Rule 2: Explicit Intent Check
    const hasExplicitIntent = this.checkExplicitIntent(ctx.intentText, ctx.routerOutput)
    if (!hasExplicitIntent) {
      const intentPhrase = this.generateCanonicalIntentPhrase(ctx.intentText, 'WRITE')
      return {
        allowExecution: false,
        canonicalActionType: 'WRITE',
        requiredInputsMissing: [],
        needsApproval: false,
        preview: null,
        reason: 'No explicit execution intent detected. Use THINK or PREPARE mode.',
        canonicalIntentPhrase: intentPhrase,
      }
    }

    // Rule 3: Canonical Task Shape
    const canonicalAction = this.mapToCanonicalAction(ctx)
    if (!canonicalAction) {
      return {
        allowExecution: false,
        canonicalActionType: null,
        requiredInputsMissing: [],
        needsApproval: false,
        preview: null,
        reason: 'Task does not map to a canonical action type.',
        canonicalIntentPhrase: 'unknown',
      }
    }

    // Rule 4: Deterministic Inputs
    const inputsCheck = this.validateRequiredInputs(canonicalAction, ctx.inputs)
    if (!inputsCheck.valid) {
      const intentPhrase = this.generateCanonicalIntentPhrase(ctx.intentText, canonicalAction)
      return {
        allowExecution: false,
        canonicalActionType: canonicalAction,
        requiredInputsMissing: inputsCheck.missing,
        needsApproval: false,
        preview: null,
        reason: `Required inputs missing: ${inputsCheck.missing.join(', ')}`,
        canonicalIntentPhrase: intentPhrase,
      }
    }

    // Rule 5: Generate Preview
    const preview = this.generatePreview(canonicalAction, ctx)
    
    // Generate idempotency key (Phase 6: idempotency for email/calendar/browser)
    const idempotencyKey = this.generateIdempotencyKey(ctx)

    // Generate canonical intent phrase
    const canonicalIntentPhrase = this.generateCanonicalIntentPhrase(ctx.intentText, canonicalAction)

    // Phase 6: Per-run caps - block if exceeded
    const caps = ctx.runCaps
    const DEFAULT_CAPS = { maxBrowserSteps: 50, maxEmailsPerRun: 20, maxCalendarPerRun: 10, maxRetries: 3 }
    if (caps) {
      const maxBrowser = caps.maxBrowserSteps ?? DEFAULT_CAPS.maxBrowserSteps
      const maxEmails = caps.maxEmailsPerRun ?? DEFAULT_CAPS.maxEmailsPerRun
      const maxCal = caps.maxCalendarPerRun ?? DEFAULT_CAPS.maxCalendarPerRun
      if (typeof caps.browserSteps === 'number' && maxBrowser !== undefined && caps.browserSteps >= maxBrowser) {
        return {
          allowExecution: false,
          canonicalActionType: canonicalAction,
          requiredInputsMissing: [],
          needsApproval: true,
          preview,
          reason: `Per-run cap exceeded: browser steps (${caps.browserSteps}/${maxBrowser})`,
          idempotencyKey,
          canonicalIntentPhrase,
          capsExceeded: { type: 'browser', current: caps.browserSteps, limit: maxBrowser },
        }
      }
      if (typeof caps.emailsSent === 'number' && maxEmails !== undefined && caps.emailsSent >= maxEmails) {
        return {
          allowExecution: false,
          canonicalActionType: canonicalAction,
          requiredInputsMissing: [],
          needsApproval: true,
          preview,
          reason: `Per-run cap exceeded: emails sent (${caps.emailsSent}/${maxEmails})`,
          idempotencyKey,
          canonicalIntentPhrase,
          capsExceeded: { type: 'email', current: caps.emailsSent, limit: maxEmails },
        }
      }
      if (typeof caps.calendarMutations === 'number' && maxCal !== undefined && caps.calendarMutations >= maxCal) {
        return {
          allowExecution: false,
          canonicalActionType: canonicalAction,
          requiredInputsMissing: [],
          needsApproval: true,
          preview,
          reason: `Per-run cap exceeded: calendar events (${caps.calendarMutations}/${maxCal})`,
          idempotencyKey,
          canonicalIntentPhrase,
          capsExceeded: { type: 'actions', current: caps.calendarMutations, limit: maxCal },
        }
      }
    }

    // Browser actions and irreversible actions ALWAYS require approval (Phase 6: irreversible preview)
    const isIrreversible = canonicalAction === 'SEND_EMAIL' || canonicalAction === 'BOOK_CALENDAR' || canonicalAction === 'BROWSER_ACTION' || canonicalAction === 'POST_SOCIAL'
    const needsApproval = isIrreversible || !preview

    // PHASE 11: Check kill switch
    let killSwitchEnabled = false
    try {
      if (ctx.userId) {
        const supabase = await createClient()
        const { data: setting } = await supabase
          .from('system_settings')
          .select('value')
          .eq('key', 'kill_switch_enabled')
          .single()
        
        killSwitchEnabled = setting?.value === true || setting?.value === 'true'
      }
    } catch (error) {
      // If kill switch check fails, fall back to environment variable
      killSwitchEnabled = process.env.EXECUTION_ENABLED === 'false'
    }

    // If execution disabled (demo mode) or kill switch enabled, block actual execution but still return evaluation
    const allowExecution = executionEnabled && !killSwitchEnabled

    return {
      allowExecution,
      canonicalActionType: canonicalAction,
      requiredInputsMissing: [],
      needsApproval,
      preview,
      reason: killSwitchEnabled ? 'Execution disabled (kill switch enabled)' :
              !executionEnabled ? 'Execution disabled (demo mode)' :
              'Execution approved by Governor',
      idempotencyKey,
      canonicalIntentPhrase,
    }
  }

  /**
   * Generate canonical intent phrase (Phase 1)
   * Examples: "write_script", "send_email", "book_calendar", etc.
   */
  private generateCanonicalIntentPhrase(intentText: string, actionType: CanonicalActionType | null): string {
    if (!actionType) return 'unknown'
    
    const lowerText = intentText.toLowerCase()
    
    switch (actionType) {
      case 'WRITE':
        if (lowerText.includes('script')) return 'write_script'
        if (lowerText.includes('email')) return 'write_email'
        if (lowerText.includes('copy') || lowerText.includes('content')) return 'write_copy'
        return 'write_content'
      
      case 'RESEARCH':
        return 'research'
      
      case 'PLAN':
        return 'plan'
      
      case 'SEND_EMAIL':
        return 'send_email'
      
      case 'POST_SOCIAL':
        return 'post_social'
      
      case 'BOOK_CALENDAR':
        return 'book_calendar'
      
      case 'BROWSER_ACTION':
        return 'browser_action'
      
      case 'API_ACTION':
        return 'api_action'
      
      case 'FILE_ACTION':
        return 'file_action'
      
      default:
        return 'unknown'
    }
  }

  /**
   * Rule 1: Explicit Intent Check
   * 
   * "write / draft / make a script / explain / help me" ALWAYS maps to THINK.
   * "send / book / apply / post / do it / execute this / run this" maps to EXECUTE.
   */
  private checkExplicitIntent(
    intentText: string,
    routerOutput: RouterOutputCanonical
  ): boolean {
    const mode = routerOutput.mode as Mode
    if (mode !== 'EXECUTE') {
      return false
    }

    const lowerText = intentText.toLowerCase()

    // Content verbs that should NEVER execute
    const contentVerbs = [
      'write', 'draft', 'make a', 'create a', 'generate a', 'explain', 'help me',
      'tell me', 'show me', 'what is', 'how to', 'analyze', 'review', 'summarize'
    ]
    const hasContentVerb = contentVerbs.some(verb => {
      const regex = new RegExp(`\\b${verb}\\b`, 'i')
      return regex.test(lowerText)
    })
    if (hasContentVerb) {
      return false // Content request, not execution
    }

    // Explicit execution verbs
    const executionVerbs = [
      'send', 'book', 'apply', 'post', 'run', 'execute',
      'schedule', 'create', 'submit', 'publish', 'deploy',
      'invite', 'cancel', 'delete', 'update', 'confirm',
      'do it', 'execute this', 'run this'
    ]
    const hasExplicitVerb = executionVerbs.some(verb => {
      const regex = new RegExp(`\\b${verb}\\b`, 'i')
      return regex.test(lowerText)
    })

    return hasExplicitVerb
  }

  /**
   * Rule 2: Map to Canonical Action Shape
   */
  private mapToCanonicalAction(ctx: ExecutionContext): CanonicalActionType | null {
    const { capability, routerOutput, intentText, inputs } = ctx
    const lowerText = intentText.toLowerCase()
    const mode = routerOutput.mode as Mode

    // Content generation (no execution)
    if (mode === 'THINK' || lowerText.includes('write') || lowerText.includes('draft') || lowerText.includes('script')) {
      return 'WRITE'
    }

    // Research (no execution)
    if (lowerText.includes('research') || lowerText.includes('find') || lowerText.includes('search')) {
      return 'RESEARCH'
    }

    // Planning (no execution)
    if (mode === 'PREPARE' || lowerText.includes('plan') || lowerText.includes('strategy')) {
      return 'PLAN'
    }

    // Check capability from inputs to determine action type
    if (capability) {
      if (capability === 'email.send' || capability.includes('email.send')) {
        return 'SEND_EMAIL'
      }
      if (capability.includes('social') || capability.includes('post')) {
        return 'POST_SOCIAL'
      }
      if (capability.includes('calendar') || capability.includes('schedule')) {
        return 'BOOK_CALENDAR'
      }
      if (capability.includes('browser') || capability.includes('web') || capability.includes('fillForm') || capability.includes('submit')) {
        return 'BROWSER_ACTION'
      }
      if (isSideEffectCapability(capability)) {
        return 'API_ACTION'
      }
    }

    // Default: no canonical mapping
    return null
  }

  /**
   * Rule 3: Validate Required Inputs
   * 
   * Execution is blocked unless all required inputs are present.
   * No inference allowed.
   */
  private validateRequiredInputs(
    actionType: CanonicalActionType,
    inputs: Record<string, any>
  ): { valid: boolean; missing: string[] } {
    const missing: string[] = []

    switch (actionType) {
      case 'SEND_EMAIL':
        if (!inputs.recipients || !Array.isArray(inputs.recipients) || inputs.recipients.length === 0) {
          missing.push('recipients')
        }
        if (!inputs.subject || typeof inputs.subject !== 'string' || inputs.subject.trim().length === 0) {
          missing.push('subject')
        }
        if (!inputs.body || typeof inputs.body !== 'string' || inputs.body.trim().length === 0) {
          missing.push('body')
        }
        break

      case 'BOOK_CALENDAR':
        if (!inputs.attendees || !Array.isArray(inputs.attendees) || inputs.attendees.length === 0) {
          missing.push('attendees')
        }
        if (!inputs.datetime || typeof inputs.datetime !== 'string') {
          missing.push('datetime')
        }
        if (!inputs.duration || typeof inputs.duration !== 'number') {
          missing.push('duration')
        }
        if (!inputs.title || typeof inputs.title !== 'string' || inputs.title.trim().length === 0) {
          missing.push('title')
        }
        break

      case 'BROWSER_ACTION':
        if (!inputs.url || typeof inputs.url !== 'string') {
          missing.push('url')
        }
        if (!inputs.steps || !Array.isArray(inputs.steps) || inputs.steps.length === 0) {
          missing.push('steps')
        }
        // For submit steps, require explicit confirmation
        const hasSubmitStep = inputs.steps?.some((step: any) => step.action === 'submit')
        if (hasSubmitStep && !inputs.explicitSubmitConfirmation) {
          missing.push('explicitSubmitConfirmation')
        }
        break

      case 'POST_SOCIAL':
        if (!inputs.platform || typeof inputs.platform !== 'string') {
          missing.push('platform')
        }
        if (!inputs.content || typeof inputs.content !== 'string' || inputs.content.trim().length === 0) {
          missing.push('content')
        }
        if (!inputs.account || typeof inputs.account !== 'string') {
          missing.push('account')
        }
        break

      case 'API_ACTION':
        if (!inputs.endpoint && !inputs.action) {
          missing.push('endpoint or action')
        }
        if (!inputs.payload && typeof inputs.payload !== 'object') {
          missing.push('payload')
        }
        if (!inputs.authConnector || typeof inputs.authConnector !== 'string') {
          missing.push('authConnector')
        }
        break

      case 'WRITE':
      case 'RESEARCH':
      case 'PLAN':
        // These don't execute, so no input validation needed
        break
    }

    return {
      valid: missing.length === 0,
      missing,
    }
  }

  /**
   * Rule 4: Generate Human-Readable Preview
   */
  private generatePreview(
    actionType: CanonicalActionType,
    ctx: ExecutionContext
  ): { title: string; summary: string; actions: string[] } | null {
    const { inputs, intentText } = ctx

    switch (actionType) {
      case 'SEND_EMAIL':
        return {
          title: 'Send Email',
          summary: `I'm about to send an email to ${inputs.recipients?.join(', ') || 'recipients'}`,
          actions: [
            `To: ${inputs.recipients?.join(', ') || 'N/A'}`,
            `Subject: ${inputs.subject || 'N/A'}`,
            `Body: ${(inputs.body || '').substring(0, 100)}${(inputs.body?.length || 0) > 100 ? '...' : ''}`,
          ],
        }

      case 'POST_SOCIAL':
        return {
          title: 'Post to Social Media',
          summary: `I'm about to post to ${inputs.platform || 'social media'}`,
          actions: [
            `Platform: ${inputs.platform || 'N/A'}`,
            `Account: ${inputs.account || 'N/A'}`,
            `Content: ${(inputs.content || '').substring(0, 100)}${(inputs.content?.length || 0) > 100 ? '...' : ''}`,
          ],
        }

      case 'BOOK_CALENDAR':
        return {
          title: 'Book Calendar Event',
          summary: `I'm about to book a calendar event`,
          actions: [
            `Title: ${inputs.title || 'N/A'}`,
            `Attendees: ${inputs.attendees?.join(', ') || 'N/A'}`,
            `Date/Time: ${inputs.datetime || 'N/A'}`,
            `Duration: ${inputs.duration || 'N/A'} minutes`,
          ],
        }

      case 'BROWSER_ACTION':
        return {
          title: 'Browser Action',
          summary: `I'm about to perform browser actions on ${inputs.url || 'website'}`,
          actions: [
            `URL: ${inputs.url || 'N/A'}`,
            `Steps: ${inputs.steps?.length || 0} actions`,
            ...(inputs.steps?.map((step: any, i: number) => `${i + 1}. ${step.action || step.type || 'action'}`) || []),
          ],
        }

      case 'API_ACTION':
        return {
          title: 'API Action',
          summary: `I'm about to perform an API action`,
          actions: [
            `Action: ${inputs.action || inputs.endpoint || 'N/A'}`,
            `Connector: ${inputs.authConnector || 'N/A'}`,
          ],
        }

      default:
        return null
    }
  }

  /**
   * Generate idempotency key for execution
   */
  private generateIdempotencyKey(ctx: ExecutionContext): string {
    const { goalId, runId, capability, inputs } = ctx
    const timestamp = Date.now()
    const inputHash = JSON.stringify(inputs).substring(0, 50)
    return `exec_${goalId || 'unknown'}_${runId || 'unknown'}_${capability || 'unknown'}_${timestamp}_${inputHash}`
  }

  /**
   * Map canonical action to permission scope
   */
  private mapActionToPermissionScope(actionType: CanonicalActionType): PermissionScope | null {
    switch (actionType) {
      case 'SEND_EMAIL':
        return 'email_send'
      case 'BOOK_CALENDAR':
        return 'calendar_write'
      case 'POST_SOCIAL':
        return 'social_post'
      case 'BROWSER_ACTION':
        return 'web_operator'
      case 'API_ACTION':
        return 'api_access'
      default:
        return null
    }
  }

  /**
   * Check if user is first-time user (for stricter limits)
   */
  private async isFirstTimeUser(userId: string): Promise<boolean> {
    try {
      const { createClient } = await import('@/lib/supabase/server')
      const supabase = await createClient()
      
      const { data: user } = await supabase
        .from('users')
        .select('created_at')
        .eq('id', userId)
        .single()
      
      if (!user) {
        return true
      }
      
      const accountAge = Date.now() - new Date(user.created_at).getTime()
      const sevenDays = 7 * 24 * 60 * 60 * 1000
      
      return accountAge < sevenDays
    } catch (error) {
      console.warn('Failed to check first-time user:', error)
      return true // Default to strict mode on error
    }
  }

  /**
   * Check if admin override is enabled (dev mode only)
   */
  isAdminOverrideEnabled(): boolean {
    return this.adminOverrideEnabled && process.env.NODE_ENV === 'development'
  }
}

/**
 * Get the Execution Governor instance
 */
export function getExecutionGovernor(): ExecutionGovernor {
  return ExecutionGovernor.getInstance()
}

/**
 * Evaluate execution request (convenience function)
 */
export async function evaluateExecutionRequest(
  ctx: ExecutionContext
): Promise<ExecutionEvaluation> {
  const governor = ExecutionGovernor.getInstance()
  return governor.evaluateExecutionRequest(ctx)
}

/**
 * Custom error for execution blocked by Governor
 */
export class ExecutionBlockedByGovernor extends Error {
  constructor(
    public evaluation: ExecutionEvaluation,
    message?: string
  ) {
    super(message || evaluation.reason)
    this.name = 'ExecutionBlockedByGovernor'
  }
}
