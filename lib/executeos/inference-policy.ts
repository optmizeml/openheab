/**
 * Safe Inference Layer
 * 
 * Determines what can be safely inferred vs. what must be asked.
 * 
 * - Inferable fields + confidence thresholds
 * - Never-infer list (anything that could trigger outreach/execution)
 * - Minimal clarifier: ask 1 question max, chips preferred
 */

import { RouterOutput } from './router'

export interface InferenceRule {
  field: string
  inferable: boolean
  confidenceThreshold: number // 0.0 - 1.0
  neverInfer?: boolean
  inferenceMethod?: 'context' | 'memory' | 'pattern' | 'default'
}

export interface InferenceResult {
  inferred: Record<string, any>
  confidence: number
  needsClarification: boolean
  clarificationQuestion?: string
  clarificationOptions?: Array<{ label: string; value: string }>
}

/**
 * Never-infer list: anything that could trigger outreach/execution
 */
const NEVER_INFER_FIELDS = new Set([
  'recipients',
  'email_addresses',
  'phone_numbers',
  'contact_list',
  'send_to',
  'target_audience', // If it would trigger outreach
  'outreach_volume',
  'send_count',
  'message_recipients',
  'schedule_time', // If not explicitly stated
  'approval_required',
  'execute_now',
  'automate',
  'connect_integration',
])

/**
 * Inferable fields with confidence thresholds
 */
const INFERENCE_RULES: InferenceRule[] = [
  {
    field: 'tone',
    inferable: true,
    confidenceThreshold: 0.6,
    inferenceMethod: 'context',
  },
  {
    field: 'format',
    inferable: true,
    confidenceThreshold: 0.7,
    inferenceMethod: 'pattern',
  },
  {
    field: 'length',
    inferable: true,
    confidenceThreshold: 0.6,
    inferenceMethod: 'default',
  },
  {
    field: 'platform',
    inferable: true,
    confidenceThreshold: 0.7,
    inferenceMethod: 'context',
  },
  {
    field: 'urgency',
    inferable: true,
    confidenceThreshold: 0.6,
    inferenceMethod: 'context',
  },
]

/**
 * Determine what can be inferred vs. what must be asked
 */
export function determineInference(
  intentText: string,
  routerOutput: RouterOutput,
  requiredFields: string[],
  availableContext?: Record<string, any>
): InferenceResult {
  const inferred: Record<string, any> = {}
  let minConfidence = 1.0
  const needsClarification: string[] = []

  for (const field of requiredFields) {
    // Check never-infer list
    if (NEVER_INFER_FIELDS.has(field)) {
      needsClarification.push(field)
      continue
    }

    // Find inference rule
    const rule = INFERENCE_RULES.find(r => r.field === field)
    if (!rule || !rule.inferable) {
      needsClarification.push(field)
      continue
    }

    // Attempt inference
    const inference = attemptInference(field, intentText, routerOutput, availableContext, rule)
    
    if (inference.confidence >= rule.confidenceThreshold) {
      inferred[field] = inference.value
      minConfidence = Math.min(minConfidence, inference.confidence)
    } else {
      needsClarification.push(field)
    }
  }

  // Generate minimal clarification (1 question max, chips preferred)
  let clarificationQuestion: string | undefined
  let clarificationOptions: Array<{ label: string; value: string }> | undefined

  if (needsClarification.length > 0) {
    const clarification = generateMinimalClarification(
      needsClarification,
      intentText,
      routerOutput
    )
    clarificationQuestion = clarification.question
    clarificationOptions = clarification.options
  }

  return {
    inferred,
    confidence: minConfidence,
    needsClarification: needsClarification.length > 0,
    clarificationQuestion,
    clarificationOptions,
  }
}

/**
 * Attempt to infer a field value
 */
function attemptInference(
  field: string,
  intentText: string,
  routerOutput: RouterOutput,
  availableContext: Record<string, any> | undefined,
  rule: InferenceRule
): { value: any; confidence: number } {
  const lowerIntent = intentText.toLowerCase()

  // Check available context first
  if (availableContext && availableContext[field]) {
    return {
      value: availableContext[field],
      confidence: 0.9,
    }
  }

  // Pattern-based inference
  if (rule.inferenceMethod === 'pattern') {
    return inferFromPattern(field, lowerIntent, routerOutput)
  }

  // Context-based inference
  if (rule.inferenceMethod === 'context') {
    return inferFromContext(field, lowerIntent, routerOutput)
  }

  // Default-based inference
  if (rule.inferenceMethod === 'default') {
    return inferFromDefault(field, routerOutput)
  }

  return { value: null, confidence: 0 }
}

/**
 * Infer from pattern matching
 */
function inferFromPattern(
  field: string,
  lowerIntent: string,
  routerOutput: RouterOutput
): { value: any; confidence: number } {
  if (field === 'format') {
    if (lowerIntent.includes('email')) return { value: 'email', confidence: 0.8 }
    if (lowerIntent.includes('script')) return { value: 'script', confidence: 0.8 }
    if (lowerIntent.includes('plan')) return { value: 'plan', confidence: 0.8 }
    if (lowerIntent.includes('checklist')) return { value: 'checklist', confidence: 0.8 }
  }

  return { value: null, confidence: 0 }
}

/**
 * Infer from context
 */
function inferFromContext(
  field: string,
  lowerIntent: string,
  routerOutput: RouterOutput
): { value: any; confidence: number } {
  if (field === 'tone') {
    if (lowerIntent.includes('professional')) return { value: 'professional', confidence: 0.9 }
    if (lowerIntent.includes('casual') || lowerIntent.includes('friendly')) return { value: 'casual', confidence: 0.9 }
    if (lowerIntent.includes('formal')) return { value: 'formal', confidence: 0.9 }
    // Default based on domain
    if (routerOutput.domain === 'sales' || routerOutput.domain === 'client_acquisition') {
      return { value: 'professional', confidence: 0.6 }
    }
  }

  if (field === 'platform') {
    if (lowerIntent.includes('linkedin')) return { value: 'linkedin', confidence: 0.9 }
    if (lowerIntent.includes('twitter') || lowerIntent.includes('x.com')) return { value: 'twitter', confidence: 0.9 }
    if (lowerIntent.includes('email')) return { value: 'email', confidence: 0.9 }
  }

  if (field === 'urgency') {
    if (lowerIntent.includes('urgent') || lowerIntent.includes('asap') || lowerIntent.includes('immediately')) {
      return { value: 'high', confidence: 0.9 }
    }
    if (lowerIntent.includes('soon')) return { value: 'medium', confidence: 0.7 }
    return { value: 'low', confidence: 0.6 }
  }

  return { value: null, confidence: 0 }
}

/**
 * Infer from default values
 */
function inferFromDefault(
  field: string,
  routerOutput: RouterOutput
): { value: any; confidence: number } {
  if (field === 'length') {
    // Default to medium length
    return { value: 'medium', confidence: 0.5 }
  }

  return { value: null, confidence: 0 }
}

/**
 * Generate minimal clarification (1 question max, chips preferred)
 */
function generateMinimalClarification(
  missingFields: string[],
  intentText: string,
  routerOutput: RouterOutput
): {
  question: string
  options: Array<{ label: string; value: string }>
} {
  // Prioritize most critical field
  const criticalField = missingFields[0]

  // Generate question and options based on field
  if (criticalField === 'recipients' || criticalField === 'email_addresses') {
    return {
      question: 'Who should receive this?',
      options: [
        { label: 'I\'ll provide the list', value: 'user_provides' },
        { label: 'Use my contact list', value: 'contact_list' },
        { label: 'Just draft it for now', value: 'draft_only' },
      ],
    }
  }

  if (criticalField === 'target_audience') {
    return {
      question: 'Who is your target audience?',
      options: [
        { label: 'Business owners', value: 'business_owners' },
        { label: 'Executives', value: 'executives' },
        { label: 'I\'ll specify', value: 'user_specifies' },
      ],
    }
  }

  if (criticalField === 'schedule_time') {
    return {
      question: 'When should this happen?',
      options: [
        { label: 'As soon as possible', value: 'asap' },
        { label: 'I\'ll specify a time', value: 'user_specifies' },
        { label: 'Just plan it', value: 'plan_only' },
      ],
    }
  }

  // Generic fallback
  return {
    question: `What ${criticalField.replace(/_/g, ' ')} do you need?`,
    options: [
      { label: 'I\'ll provide it', value: 'user_provides' },
      { label: 'Use default', value: 'default' },
    ],
  }
}

/**
 * Check if field is in never-infer list
 */
export function isNeverInfer(field: string): boolean {
  return NEVER_INFER_FIELDS.has(field)
}
