/**
 * Clarifying Question Engine
 * 
 * Generates high-quality clarifying questions when:
 * - Intent is ambiguous
 * - Missing critical inputs
 * - Action is high-risk
 * - User says "do everything" without constraints
 * 
 * Rules:
 * - Max 1-2 questions
 * - Minimum needed to proceed safely
 * - Multiple choice where possible
 * - Show chips/buttons for answers
 */

import { getOpenAIClient } from '@/lib/openai'
import { type RouterOutput } from './router'

export interface ClarificationOption {
  label: string
  value: string
  explanation: string // What this answer would change in the plan
}

export interface Clarification {
  question: string
  options: ClarificationOption[]
  fallbackPlan: string // What to do if user ignores the question
  critical: boolean // If true, must get answer before proceeding
}

/**
 * Generate clarifying question(s) based on router output and context
 */
export async function generateClarification(
  intentText: string,
  routerOutput: RouterOutput,
  context?: {
    missingInputs?: string[]
    highRiskActions?: string[]
    ambiguousPhrases?: string[]
  }
): Promise<Clarification | null> {
  // If router already provided clarification, use it
  if (routerOutput.requiresClarification && routerOutput.clarificationQuestion) {
    return {
      question: routerOutput.clarificationQuestion,
      options: routerOutput.clarificationOptions || [],
      fallbackPlan: routerOutput.fallbackPlan || 'Generate content only (THINK mode)',
      critical: routerOutput.confidence.mode < 0.7, // Critical if very low confidence
    }
  }

  // Check if clarification is needed based on context
  const needsClarification = 
    routerOutput.confidence.mode < 0.85 ||
    routerOutput.confidence.domain < 0.85 ||
    routerOutput.confidence.actionability < 0.85 ||
    (context?.missingInputs && context.missingInputs.length > 0) ||
    (context?.highRiskActions && context.highRiskActions.length > 0) ||
    (context?.ambiguousPhrases && context.ambiguousPhrases.length > 0)

  if (!needsClarification) {
    return null
  }

  // Generate clarification using LLM
  return await generateClarificationLLM(intentText, routerOutput, context)
}

/**
 * Generate clarification using LLM
 */
async function generateClarificationLLM(
  intentText: string,
  routerOutput: RouterOutput,
  context?: {
    missingInputs?: string[]
    highRiskActions?: string[]
    ambiguousPhrases?: string[]
  }
): Promise<Clarification> {
  const openai = getOpenAIClient()

  const prompt = `You are a clarifying question generator. Generate the BEST single question to ask the user to proceed safely.

Context:
- User Intent: "${intentText}"
- Current Classification:
  - MODE: ${routerOutput.mode} (confidence: ${routerOutput.confidence.mode})
  - DOMAIN: ${routerOutput.domain} (confidence: ${routerOutput.confidence.domain})
  - ACTIONABILITY: ${routerOutput.actionability} (confidence: ${routerOutput.confidence.actionability})
${context?.missingInputs ? `- Missing Inputs: ${context.missingInputs.join(', ')}` : ''}
${context?.highRiskActions ? `- High Risk Actions: ${context.highRiskActions.join(', ')}` : ''}
${context?.ambiguousPhrases ? `- Ambiguous Phrases: ${context.ambiguousPhrases.join(', ')}` : ''}

RULES (PHASE 3 - MAKE IT FEEL HUMAN):
- Ask MAX 1 question (if multiple needed, combine into one)
- Question must be the MINIMUM needed to proceed safely
- Provide 2-6 answer options (chips/buttons)
- Chip labels must be CRISP and ACTIONABLE:
  - "Just write it" (not "Generate content")
  - "Write + send" (not "Create and execute")
  - "Plan first" (not "Create a plan")
  - "Connect Gmail" (not "Requires Gmail integration")
- Each option explanation must be ONE sentence explaining what happens after selection
- If confidence is very low (< 0.7), mark as critical
- Fallback plan should be the safest default action
- Questions should feel conversational, not robotic

Return JSON:
{
  "question": "Single clarifying question",
  "options": [
    {
      "label": "Option 1",
      "value": "option1",
      "explanation": "What this answer would change in the plan"
    }
  ],
  "fallbackPlan": "What to do if user ignores the question",
  "critical": boolean
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a precise clarifying question generator. Always return valid JSON.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const content = response.choices[0]?.message?.content
    if (!content) {
      return createDefaultClarification(routerOutput)
    }

    const parsed = JSON.parse(content)
    
    return {
      question: parsed.question || 'Do you want me to write/create content, or actually execute actions?',
      options: parsed.options || createDefaultOptions(),
      fallbackPlan: parsed.fallbackPlan || 'Generate content only (THINK mode)',
      critical: parsed.critical || routerOutput.confidence.mode < 0.7,
    }
  } catch (error: any) {
    console.error('Error generating clarification:', error)
    return createDefaultClarification(routerOutput)
  }
}

/**
 * Create default clarification (safe fallback)
 */
function createDefaultClarification(routerOutput: RouterOutput): Clarification {
  return {
    question: 'Do you want me to write/create content, or actually execute actions?',
    options: createDefaultOptions(),
    fallbackPlan: 'Generate content only (THINK mode)',
    critical: routerOutput.confidence.mode < 0.7,
  }
}

/**
 * Create default options
 */
function createDefaultOptions(): ClarificationOption[] {
  return [
    {
      label: 'Write/create content',
      value: 'think',
      explanation: 'I will generate content without taking any actions',
    },
    {
      label: 'Plan/draft only',
      value: 'prepare',
      explanation: 'I will create a plan or draft without executing',
    },
    {
      label: 'Execute actions',
      value: 'execute',
      explanation: 'I will take real-world actions (sending, applying, etc.)',
    },
  ]
}

/**
 * Detect missing critical inputs from intent
 */
export function detectMissingInputs(intentText: string, domain: string): string[] {
  const missing: string[] = []
  const lowerText = intentText.toLowerCase()

  // Sales/client acquisition domain
  if (domain === 'sales' || domain === 'client_acquisition') {
    if (!lowerText.includes('target') && !lowerText.includes('audience') && !lowerText.includes('customer')) {
      missing.push('target_audience')
    }
    if (!lowerText.includes('offer') && !lowerText.includes('service') && !lowerText.includes('product')) {
      missing.push('offer_details')
    }
  }

  // Admin/scheduling domain
  if (domain === 'admin') {
    if (lowerText.includes('schedule') || lowerText.includes('meeting')) {
      if (!lowerText.includes('time') && !lowerText.includes('when') && !lowerText.includes('date')) {
        missing.push('time_window')
      }
    }
  }

  // Recruiting domain
  if (domain === 'recruiting') {
    if (!lowerText.includes('role') && !lowerText.includes('position') && !lowerText.includes('job')) {
      missing.push('job_criteria')
    }
    if (!lowerText.includes('location') && !lowerText.includes('remote')) {
      missing.push('location')
    }
  }

  return missing
}

/**
 * Detect high-risk actions in intent
 */
export function detectHighRiskActions(intentText: string): string[] {
  const risks: string[] = []
  const lowerText = intentText.toLowerCase()

  if (lowerText.includes('send') && (lowerText.includes('100') || lowerText.includes('many') || lowerText.includes('all'))) {
    risks.push('bulk_sending')
  }

  if (lowerText.includes('delete') || lowerText.includes('remove') || lowerText.includes('cancel')) {
    risks.push('destructive_action')
  }

  if (lowerText.includes('everything') || lowerText.includes('all') || lowerText.includes('do it all')) {
    risks.push('unbounded_scope')
  }

  return risks
}

/**
 * Detect ambiguous phrases
 */
export function detectAmbiguousPhrases(intentText: string): string[] {
  const ambiguous: string[] = []
  const lowerText = intentText.toLowerCase()

  const ambiguousPatterns = [
    'do it',
    'handle it',
    'take care of it',
    'figure it out',
    'make it happen',
    'get it done',
  ]

  for (const pattern of ambiguousPatterns) {
    if (lowerText.includes(pattern)) {
      ambiguous.push(pattern)
    }
  }

  return ambiguous
}
