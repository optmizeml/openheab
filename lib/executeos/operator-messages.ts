/**
 * EXECUTIONOS — OPERATOR COMMUNICATION LAYER
 * 
 * Transforms technical events into professional operator-grade explanations.
 * Users should feel: "Someone competent is handling this for me."
 */

export type OperatorStage = 'planning' | 'acting' | 'waiting' | 'verifying' | 'completed' | 'blocked' | 'recovered' | 'failed'

export type ConfidenceLevel = 'high' | 'medium' | 'low'

export interface OperatorMessage {
  id: string
  runId?: string
  goalId?: string
  stage: OperatorStage
  summary: string
  detail?: string
  confidence?: ConfidenceLevel
  createdAt: number
  /** RULE 4: Time expectation */
  timeExpectation?: '<5s' | '5-30s' | '>30s'
  /** RULE 5: Blocked guidance sections */
  blockedGuidance?: {
    whatHappened: string
    whatYouNeedToDo: string
    whatHappensAfter: string
  }
  /** RULE 6: Completion report data */
  completionReport?: {
    outcome: string
    proof: string
    impact: string
  }
}

export interface MessageContext {
  event: {
    kind: string
    data?: Record<string, unknown>
    message?: string
    ts?: string
  }
  goal?: {
    id: string
    intent_text?: string | null
    type?: string
  }
  runId?: string
  previousMessages?: OperatorMessage[]
  /** Domain/action context for better explanations */
  domain?: string
  actionType?: string
  /** RULE 7: Silent mode - monitor-triggered success */
  silentMode?: boolean
  monitorTriggered?: boolean
}

/**
 * RULE 2: ACTION NARRATIVE ENGINE
 * Converts technical events into professional operator explanations.
 * Never shows internal tool names.
 */
export function generateOperatorMessage(context: MessageContext): OperatorMessage | null {
  const { event, goal, runId, domain, actionType } = context
  const eventId = (event as any).id || `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  const createdAt = event.ts ? new Date(event.ts).getTime() : Date.now()

  // Extract intent/goal context
  const goalText = goal?.intent_text || goal?.type || 'this task'
  const domainContext = domain || extractDomainFromEvent(event, goal)

  // RULE 2: Generate stage-specific messages
  switch (event.kind) {
    case 'intent_received':
    case 'intent_receipt':
      return {
        id: eventId,
        runId,
        goalId: goal?.id,
        stage: 'planning',
        summary: `Figuring out how to ${humanizeIntent(goalText)}`,
        detail: `Analyzing the steps needed to ${humanizeIntent(goalText)}`,
        confidence: 'high',
        createdAt,
        timeExpectation: '<5s',
      }

    case 'plan_generated':
    case 'execution_plan':
      const planSteps = (event.data as any)?.plan?.steps || (event.data as any)?.steps || []
      return {
        id: eventId,
        runId,
        goalId: goal?.id,
        stage: 'planning',
        summary: `Prepared ${planSteps.length} step${planSteps.length !== 1 ? 's' : ''} to ${humanizeIntent(goalText)}`,
        detail: planSteps.length > 0
          ? `Step 1: ${humanizeStep(planSteps[0], domainContext)}`
          : undefined,
        confidence: 'high',
        createdAt,
        timeExpectation: estimateTimeExpectation(planSteps.length, domainContext),
      }

    case 'plan_step_started':
    case 'action':
      const stepDescription = event.message || (event.data as any)?.description || (event.data as any)?.step?.description
      return {
        id: eventId,
        runId,
        goalId: goal?.id,
        stage: 'acting',
        summary: humanizeStep(stepDescription || 'Executing step', domainContext),
        detail: stepDescription ? undefined : `Working on ${domainContext || 'the task'}`,
        confidence: 'medium',
        createdAt,
        timeExpectation: estimateTimeExpectation(1, domainContext),
      }

    case 'plan_step_completed':
    case 'result':
      const resultMessage = event.message || (event.data as any)?.result || 'Step completed'
      return {
        id: eventId,
        runId,
        goalId: goal?.id,
        stage: 'verifying',
        summary: humanizeResult(resultMessage, domainContext),
        detail: `Confirming ${resultMessage.toLowerCase()}`,
        confidence: deriveConfidence(event),
        createdAt,
      }

    case 'execution_started':
      return {
        id: eventId,
        runId,
        goalId: goal?.id,
        stage: 'acting',
        summary: `Starting to ${humanizeIntent(goalText)}`,
        detail: `Beginning execution`,
        confidence: 'high',
        createdAt,
        timeExpectation: estimateTimeExpectation(5, domainContext),
      }

    case 'execution_paused':
    case 'user_input_requested':
      const reason = (event.data as any)?.reason || 'user_action_required'
      const instructions = Array.isArray((event.data as any)?.instructions)
        ? (event.data as any).instructions
        : ['Complete the step, then click Continue.']
      
      return {
        id: eventId,
        runId,
        goalId: goal?.id,
        stage: 'blocked',
        summary: generateBlockedSummary(reason, domainContext),
        detail: instructions[0] || 'Your input is required to continue.',
        confidence: 'high',
        createdAt,
        blockedGuidance: {
          whatHappened: generateWhatHappened(reason, domainContext),
          whatYouNeedToDo: generateWhatYouNeedToDo(reason, instructions),
          whatHappensAfter: generateWhatHappensAfter(reason, domainContext),
        },
      }

    case 'execution_resumed':
      return {
        id: eventId,
        runId,
        goalId: goal?.id,
        stage: 'recovered',
        summary: 'Continuing where we left off',
        detail: 'Resuming execution',
        confidence: 'high',
        createdAt,
      }

    case 'execution_completed':
      const terminal = (event.data as any)?.terminal
      const proofAnchors = (event.data as any)?.proofAnchorCount || 0
      const isMonitorTriggered = context.monitorTriggered || (event.data as any)?.monitorTriggered === true
      
      if (terminal === 'COMPLETE' || terminal === 'COMPLETE_WITH_PROOF') {
        // RULE 7: Silent mode for monitor-triggered successes - only summary
        if (isMonitorTriggered || context.silentMode) {
          return {
            id: eventId,
            runId,
            goalId: goal?.id,
            stage: 'completed',
            summary: `Completed: ${humanizeIntent(goalText)}`,
            detail: undefined, // No detail in silent mode
            confidence: proofAnchors > 0 ? 'high' : 'medium',
            createdAt,
            completionReport: {
              outcome: `Successfully ${humanizeIntent(goalText)}`,
              proof: proofAnchors > 0 ? `${proofAnchors} verification point${proofAnchors !== 1 ? 's' : ''}` : 'Action completed',
              impact: generateImpact(goalText, domainContext),
            },
          }
        }
        
        return {
          id: eventId,
          runId,
          goalId: goal?.id,
          stage: 'completed',
          summary: `Successfully ${humanizeIntent(goalText)}`,
          detail: proofAnchors > 0 ? `Verified with ${proofAnchors} proof point${proofAnchors !== 1 ? 's' : ''}` : undefined,
          confidence: proofAnchors > 0 ? 'high' : 'medium',
          createdAt,
          completionReport: generateCompletionReport(event, goalText, domainContext, proofAnchors),
        }
      }
      return null

    case 'error':
      const errorMsg = event.message || (event.data as any)?.message || 'An error occurred'
      return {
        id: eventId,
        runId,
        goalId: goal?.id,
        stage: 'failed',
        summary: humanizeError(errorMsg, domainContext),
        detail: `Could not complete: ${errorMsg}`,
        confidence: 'high',
        createdAt,
      }

    case 'info':
      const infoMsg = event.message || 'Processing'
      if (infoMsg.includes('Still working') || infoMsg.includes('still_working')) {
        return {
          id: eventId,
          runId,
          goalId: goal?.id,
          stage: 'waiting',
          summary: 'This may take a moment',
          detail: 'Still processing your request',
          confidence: 'medium',
          createdAt,
          timeExpectation: '>30s',
        }
      }
      return null

    default:
      // Only generate messages for important events
      return null
  }
}

/**
 * Extract domain context from event or goal
 */
function extractDomainFromEvent(event: any, goal?: { type?: string; intent_text?: string | null }): string {
  if (goal?.type) {
    const typeMap: Record<string, string> = {
      'GET_CLIENTS': 'client acquisition',
      'APPLY_JOBS': 'job applications',
      'RUN_SOCIAL': 'social media',
      'CUSTOM_EXECUTION': 'your request',
    }
    return typeMap[goal.type] || 'the task'
  }
  
  if (event.data?.domain) {
    return String(event.data.domain)
  }
  
  if (event.data?.actionType) {
    return String(event.data.actionType)
  }
  
  return 'the task'
}

/**
 * Humanize intent text
 */
function humanizeIntent(intent: string): string {
  // Remove technical jargon, make it conversational
  return intent
    .replace(/^send (an )?email/i, 'send an email')
    .replace(/^cancel (my )?subscription/i, 'cancel your subscription')
    .replace(/^find (companies|jobs)/i, 'find opportunities')
    .replace(/^apply (for|to)/i, 'apply for jobs')
    .toLowerCase()
    .slice(0, 100)
}

/**
 * Humanize step description
 */
function humanizeStep(step: string, domain?: string): string {
  // Remove internal tool names, make it human-readable
  let humanized = step
    .replace(/browser_operator\./gi, '')
    .replace(/gmail_api\./gi, '')
    .replace(/calendar_api\./gi, '')
    .replace(/execute\(/gi, '')
    .replace(/navigate\(/gi, 'Opening ')
    .replace(/click\(/gi, 'Clicking ')
    .replace(/fill\(/gi, 'Entering ')
    .replace(/select\(/gi, 'Selecting ')
    .replace(/wait\(/gi, 'Waiting for ')
    .replace(/extract\(/gi, 'Getting ')
    .replace(/send_email\(/gi, 'Sending email')
    .replace(/create_event\(/gi, 'Creating calendar event')
    .replace(/find_website\(/gi, 'Finding website')
    .replace(/get_page_content\(/gi, 'Reading page')
    .replace(/submit_form\(/gi, 'Submitting form')
    .replace(/verify\(/gi, 'Verifying ')
    .replace(/['"]/g, '')
    .replace(/\(.*?\)/g, '')
    .trim()

  // Capitalize first letter
  if (humanized.length > 0) {
    humanized = humanized.charAt(0).toUpperCase() + humanized.slice(1)
  }

  // Add domain context if missing
  if (domain && !humanized.toLowerCase().includes(domain.toLowerCase())) {
    humanized = `${humanized} on ${domain}`
  }

  return humanized || 'Working on the task'
}

/**
 * Humanize result message
 */
function humanizeResult(result: string, domain?: string): string {
  if (result.includes('sent') || result.includes('email')) {
    return 'Email sent successfully'
  }
  if (result.includes('created') || result.includes('event')) {
    return 'Calendar event created'
  }
  if (result.includes('cancelled') || result.includes('canceled')) {
    return 'Subscription cancelled'
  }
  if (result.includes('found') || result.includes('located')) {
    return 'Information found'
  }
  return result.charAt(0).toUpperCase() + result.slice(1)
}

/**
 * RULE 3: Derive confidence from event data
 */
function deriveConfidence(event: any): ConfidenceLevel {
  const data = event.data || {}
  
  // High confidence: verification passed, proof anchors present
  if (data.verificationPassed === true || data.proofAnchors || data.proof_anchor_count > 0) {
    return 'high'
  }
  
  // Medium confidence: step completed but no verification
  if (event.kind === 'plan_step_completed' || event.kind === 'result') {
    return 'medium'
  }
  
  // Low confidence: fallback used, repairs made
  if (data.fallbackUsed === true || data.repairsMade === true || data.retryCount > 0) {
    return 'low'
  }
  
  return 'medium'
}

/**
 * RULE 4: Estimate time expectation based on node count and domain
 */
function estimateTimeExpectation(nodeCount: number, domain?: string): '<5s' | '5-30s' | '>30s' {
  // Fast domains (simple actions)
  const fastDomains = ['email', 'calendar', 'notification']
  if (domain && fastDomains.some(d => domain.toLowerCase().includes(d))) {
    return nodeCount <= 2 ? '<5s' : '5-30s'
  }
  
  // Medium complexity
  if (nodeCount <= 3) {
    return '5-30s'
  }
  
  // Complex operations
  return '>30s'
}

/**
 * RULE 5: Generate blocked guidance sections
 */
function generateWhatHappened(reason: string, domain?: string): string {
  const reasonMap: Record<string, string> = {
    'CAPTCHA': `${domain || 'The site'} requires a security check`,
    '2FA': `${domain || 'The service'} requires two-factor authentication`,
    'confirm_payment': 'Payment confirmation is required',
    'pair_browser': 'Browser pairing is needed to continue',
    'human_takeover': 'Manual verification is required',
    'introspection_pending': 'Reviewing the current state',
  }
  return reasonMap[reason] || `${domain || 'The system'} requires your input`
}

function generateWhatYouNeedToDo(reason: string, instructions: string[]): string {
  if (instructions.length > 0) {
    return instructions[0]
  }
  
  const defaultMap: Record<string, string> = {
    'CAPTCHA': 'Complete the CAPTCHA verification',
    '2FA': 'Enter the verification code from your authenticator app',
    'confirm_payment': 'Confirm the payment details',
    'pair_browser': 'Open Settings → Browser and complete the pairing process',
    'human_takeover': 'Review and approve the action',
  }
  return defaultMap[reason] || 'Complete the required step'
}

function generateWhatHappensAfter(reason: string, domain?: string): string {
  return `I'll continue automatically once you're done. The process will resume seamlessly.`
}

function generateBlockedSummary(reason: string, domain?: string): string {
  const summaryMap: Record<string, string> = {
    'CAPTCHA': `${domain || 'The site'} requires a security check. I'll continue once you complete it.`,
    '2FA': `${domain || 'The service'} requires a one-time code. Enter the code and I'll continue automatically.`,
    'confirm_payment': "Payment confirmation required. I'll continue once confirmed.",
    'pair_browser': "Browser pairing needed. Complete the pairing and I'll continue.",
    'human_takeover': "Manual verification required. I'll continue once approved.",
  }
  return summaryMap[reason] || `${domain || 'The system'} requires your input. I'll continue once you're done.`
}

/**
 * RULE 6: Generate completion report
 */
function generateCompletionReport(
  event: any,
  goalText: string,
  domain?: string,
  proofAnchors?: number
): OperatorMessage['completionReport'] {
  const data = event.data || {}
  
  return {
    outcome: `Successfully ${humanizeIntent(goalText)}`,
    proof: proofAnchors && proofAnchors > 0
      ? `${proofAnchors} verification point${proofAnchors !== 1 ? 's' : ''} confirmed`
      : 'Action completed',
    impact: generateImpact(goalText, domain),
  }
}

function generateImpact(goalText: string, domain?: string): string {
  if (goalText.toLowerCase().includes('cancel') || goalText.toLowerCase().includes('subscription')) {
    return "You won't be charged next cycle"
  }
  if (goalText.toLowerCase().includes('email') || goalText.toLowerCase().includes('send')) {
    return 'The recipient will receive your message'
  }
  if (goalText.toLowerCase().includes('apply') || goalText.toLowerCase().includes('job')) {
    return 'Your application has been submitted'
  }
  return 'The task is complete'
}

/**
 * Humanize error messages
 */
function humanizeError(error: string, domain?: string): string {
  if (error.includes('layout') || error.includes('changed')) {
    return `The site layout changed and I couldn't safely proceed`
  }
  if (error.includes('timeout') || error.includes('time out')) {
    return `The request timed out. Please try again`
  }
  if (error.includes('not found') || error.includes('404')) {
    return `The page wasn't found. It may have been moved or removed`
  }
  if (error.includes('permission') || error.includes('access')) {
    return `Access denied. Please check your permissions`
  }
  return error.charAt(0).toUpperCase() + error.slice(1)
}
