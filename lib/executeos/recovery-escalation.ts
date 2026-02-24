/**
 * Recovery & Escalation
 * 
 * PHASE 10 — RECOVERY & ESCALATION
 * 
 * When execution fails:
 * - Retry intelligently
 * - Switch strategy
 * - Fall back to browser
 * - Ask for ONE missing input
 * - Never fail silently
 * 
 * Add Incident Mode:
 * "I paused because... Here's the fastest fix."
 */

import { getOpenAIClient } from '@/lib/openai'

export type FailureType = 
  | 'network_error'
  | 'authentication_error'
  | 'rate_limit'
  | 'invalid_input'
  | 'missing_input'
  | 'timeout'
  | 'browser_error'
  | 'connector_error'
  | 'unknown'

export type RetryStrategy = 
  | 'immediate_retry'
  | 'exponential_backoff'
  | 'switch_strategy'
  | 'fallback_browser'
  | 'request_input'
  | 'escalate'

export interface ExecutionFailure {
  type: FailureType
  message: string
  stepId?: string
  attempt: number
  maxAttempts: number
  context?: Record<string, any>
}

export interface RecoveryPlan {
  strategy: RetryStrategy
  shouldRetry: boolean
  retryDelay?: number // milliseconds
  newStrategy?: string
  fallbackAction?: string
  requiredInput?: {
    field: string
    description: string
    example?: string
  }
  escalationMessage?: string
  reasoning: string
}

export interface IncidentReport {
  id: string
  userId: string
  runId: string
  failure: ExecutionFailure
  recoveryPlan: RecoveryPlan
  paused: boolean
  message: string // "I paused because... Here's the fastest fix."
  createdAt: string
  resolvedAt?: string
}

/**
 * Analyze failure and determine recovery strategy
 */
export async function analyzeFailure(
  failure: ExecutionFailure
): Promise<RecoveryPlan> {
  const openai = getOpenAIClient()

  const prompt = `Analyze this execution failure and determine the best recovery strategy.

Failure:
- Type: ${failure.type}
- Message: ${failure.message}
- Attempt: ${failure.attempt}/${failure.maxAttempts}
- Context: ${JSON.stringify(failure.context || {}, null, 2)}

Recovery Strategies:
1. immediate_retry - Retry immediately (for transient errors like network hiccups)
2. exponential_backoff - Retry with increasing delays (for rate limits, temporary issues)
3. switch_strategy - Try a different approach (e.g., switch from API to browser)
4. fallback_browser - Use browser operator as fallback
5. request_input - Ask user for missing required input
6. escalate - Pause and escalate to user with incident report

Rules:
- Network errors → immediate_retry (up to 2 times), then exponential_backoff
- Authentication errors → escalate (cannot auto-fix)
- Rate limits → exponential_backoff
- Invalid input → request_input (if fixable), else escalate
- Missing input → request_input
- Timeout → switch_strategy or fallback_browser
- Browser errors → switch_strategy or escalate
- Connector errors → fallback_browser or escalate
- Unknown → escalate (safe default)

If attempt >= maxAttempts, do NOT retry. Escalate instead.

Return JSON:
{
  "strategy": "RetryStrategy",
  "shouldRetry": true/false,
  "retryDelay": milliseconds (if retry),
  "newStrategy": "description of new strategy" (if switch_strategy),
  "fallbackAction": "description of fallback" (if fallback_browser),
  "requiredInput": {
    "field": "field name",
    "description": "what's needed",
    "example": "example value"
  } (if request_input),
  "escalationMessage": "message for user" (if escalate),
  "reasoning": "why this strategy"
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a recovery strategy analyzer. Determine the best recovery approach for execution failures. Always output valid JSON.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.2,
    })

    const content = response.choices[0]?.message?.content
    if (!content) {
      return getDefaultRecoveryPlan(failure)
    }

    return JSON.parse(content) as RecoveryPlan
  } catch (error) {
    console.warn('Failed to analyze failure:', error)
    return getDefaultRecoveryPlan(failure)
  }
}

/**
 * Get default recovery plan (when analysis fails)
 */
function getDefaultRecoveryPlan(failure: ExecutionFailure): RecoveryPlan {
  // Safe default: escalate if max attempts reached, otherwise retry with backoff
  if (failure.attempt >= failure.maxAttempts) {
    return {
      strategy: 'escalate',
      shouldRetry: false,
      escalationMessage: `Execution failed after ${failure.maxAttempts} attempts: ${failure.message}`,
      reasoning: 'Max attempts reached, escalating to user',
    }
  }

  return {
    strategy: 'exponential_backoff',
    shouldRetry: true,
    retryDelay: Math.min(1000 * Math.pow(2, failure.attempt), 30000), // Max 30s
    reasoning: 'Default recovery: exponential backoff',
  }
}

/**
 * Calculate retry delay for exponential backoff
 */
export function calculateRetryDelay(attempt: number, baseDelay: number = 1000): number {
  return Math.min(baseDelay * Math.pow(2, attempt), 30000) // Max 30 seconds
}

/**
 * Determine if failure is retryable
 */
export function isRetryableFailure(failure: ExecutionFailure): boolean {
  const retryableTypes: FailureType[] = [
    'network_error',
    'rate_limit',
    'timeout',
    'browser_error',
  ]

  return retryableTypes.includes(failure.type) && failure.attempt < failure.maxAttempts
}

/**
 * Determine if failure requires user input
 */
export function requiresUserInput(failure: ExecutionFailure): boolean {
  return failure.type === 'missing_input' || failure.type === 'invalid_input'
}

/**
 * Create incident report
 */
export async function createIncidentReport(
  userId: string,
  runId: string,
  failure: ExecutionFailure,
  recoveryPlan: RecoveryPlan
): Promise<IncidentReport> {
  const message = await generateIncidentMessage(failure, recoveryPlan)

  return {
    id: `incident_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    userId,
    runId,
    failure,
    recoveryPlan,
    paused: true,
    message,
    createdAt: new Date().toISOString(),
  }
}

/**
 * Generate incident message ("I paused because... Here's the fastest fix.")
 */
async function generateIncidentMessage(
  failure: ExecutionFailure,
  recoveryPlan: RecoveryPlan
): Promise<string> {
  const openai = getOpenAIClient()

  const prompt = `Generate a clear, helpful incident message for the user. Format: "I paused because... Here's the fastest fix."

Failure: ${failure.message}
Type: ${failure.type}
Recovery Strategy: ${recoveryPlan.strategy}
${recoveryPlan.requiredInput ? `Required Input: ${recoveryPlan.requiredInput.description}` : ''}
${recoveryPlan.escalationMessage ? `Escalation: ${recoveryPlan.escalationMessage}` : ''}

Generate a message that:
1. Explains what went wrong (briefly)
2. Provides the fastest fix or next step
3. Is calm and helpful, not defensive
4. If input is needed, asks for ONE thing clearly

Format: "I paused because [reason]. Here's the fastest fix: [fix]."`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are an incident reporter. Generate clear, helpful incident messages. Be calm and solution-focused.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.3,
    })

    return response.choices[0]?.message?.content || `I paused because ${failure.message}. Here's the fastest fix: ${recoveryPlan.escalationMessage || 'Please review and try again.'}`
  } catch (error) {
    console.warn('Failed to generate incident message:', error)
    return `I paused because ${failure.message}. Here's the fastest fix: ${recoveryPlan.escalationMessage || 'Please review and try again.'}`
  }
}

/**
 * Determine if should switch to browser fallback
 */
export function shouldSwitchToBrowser(failure: ExecutionFailure): boolean {
  // Switch to browser if:
  // 1. Connector error (API not working)
  // 2. Timeout (API too slow)
  // 3. Authentication error (but browser might work)
  // 4. Multiple retries failed

  const browserFallbackTypes: FailureType[] = [
    'connector_error',
    'timeout',
    'browser_error', // Already browser, but might need different approach
  ]

  return browserFallbackTypes.includes(failure.type) || failure.attempt >= 2
}

/**
 * Extract missing input from failure
 */
export async function extractMissingInput(
  failure: ExecutionFailure
): Promise<{
  field: string
  description: string
  example?: string
} | null> {
  if (!requiresUserInput(failure)) {
    return null
  }

  const openai = getOpenAIClient()

  const prompt = `Extract the missing or invalid input from this failure message.

Failure Message: "${failure.message}"
Failure Type: ${failure.type}
Context: ${JSON.stringify(failure.context || {}, null, 2)}

Extract:
1. What field/input is missing or invalid?
2. What description would help the user provide it?
3. An example value (if helpful)

Return JSON:
{
  "field": "field name",
  "description": "what's needed",
  "example": "example value" (optional)
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are an input extractor. Extract missing or invalid input requirements from error messages. Always output valid JSON.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.2,
    })

    const content = response.choices[0]?.message?.content
    if (!content) {
      return null
    }

    return JSON.parse(content) as { field: string; description: string; example?: string }
  } catch (error) {
    console.warn('Failed to extract missing input:', error)
    return null
  }
}

/**
 * Resolve incident (mark as resolved)
 */
export function resolveIncident(incident: IncidentReport): IncidentReport {
  return {
    ...incident,
    paused: false,
    resolvedAt: new Date().toISOString(),
  }
}

/**
 * Get recovery action message for user
 */
export function getRecoveryActionMessage(recoveryPlan: RecoveryPlan): string {
  if (recoveryPlan.strategy === 'request_input' && recoveryPlan.requiredInput) {
    return `I need ${recoveryPlan.requiredInput.description}${recoveryPlan.requiredInput.example ? ` (e.g., ${recoveryPlan.requiredInput.example})` : ''}.`
  }

  if (recoveryPlan.strategy === 'escalate' && recoveryPlan.escalationMessage) {
    return recoveryPlan.escalationMessage
  }

  if (recoveryPlan.strategy === 'switch_strategy' && recoveryPlan.newStrategy) {
    return `Switching to a different approach: ${recoveryPlan.newStrategy}`
  }

  if (recoveryPlan.strategy === 'fallback_browser' && recoveryPlan.fallbackAction) {
    return `Using browser fallback: ${recoveryPlan.fallbackAction}`
  }

  if (recoveryPlan.shouldRetry) {
    return `Retrying... (attempt ${recoveryPlan.retryDelay ? `in ${Math.round(recoveryPlan.retryDelay / 1000)}s` : 'now'})`
  }

  return 'Recovery plan determined. Please review.'
}
