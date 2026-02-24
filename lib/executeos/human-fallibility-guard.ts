/**
 * PHASE A: Human Fallibility Guard
 * 
 * Detects:
 * - Contradictions across last N messages
 * - Panic language ("wait", "don't", "stop", "actually", "hold on")
 * - Sudden intent reversals
 * - Copy-pasted instructions that conflict with prior context
 * - Ambiguous pronouns ("that", "it", "the thing")
 * - Emotional urgency that increases error risk
 * 
 * If detected:
 * - Auto-pause execution
 * - Explain why calmly
 * - Ask for confirmation with clear choices
 * - Default to NOT executing
 */

import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'

export interface FallibilityDetection {
  detected: boolean
  type: 'contradiction' | 'panic' | 'intent_reversal' | 'ambiguous' | 'emotional_urgency' | null
  severity: 'low' | 'medium' | 'high' | 'critical'
  explanation: string
  suggestedAction: 'pause' | 'clarify' | 'abort'
  clarificationQuestion?: string
  clarificationOptions?: Array<{ label: string; value: string; explanation?: string }>
}

export interface MessageContext {
  message: string
  timestamp: string
  mode?: 'THINK' | 'PREPARE' | 'EXECUTE'
  intent?: string
}

/**
 * Check for human fallibility indicators
 */
export async function checkHumanFallibility(
  userId: string,
  currentMessage: string,
  recentMessages: MessageContext[] = []
): Promise<FallibilityDetection> {
  // Get recent conversation history if not provided
  if (recentMessages.length === 0) {
    recentMessages = await getRecentMessages(userId, 10)
  }

  // 1. Check for panic language
  const panicCheck = detectPanicLanguage(currentMessage, recentMessages)
  if (panicCheck.detected) {
    return panicCheck
  }

  // 2. Check for contradictions
  const contradictionCheck = await detectContradictions(currentMessage, recentMessages)
  if (contradictionCheck.detected) {
    return contradictionCheck
  }

  // 3. Check for intent reversals
  const reversalCheck = detectIntentReversal(currentMessage, recentMessages)
  if (reversalCheck.detected) {
    return reversalCheck
  }

  // 4. Check for ambiguous pronouns
  const ambiguousCheck = detectAmbiguousPronouns(currentMessage, recentMessages)
  if (ambiguousCheck.detected) {
    return ambiguousCheck
  }

  // 5. Check for emotional urgency
  const urgencyCheck = detectEmotionalUrgency(currentMessage, recentMessages)
  if (urgencyCheck.detected) {
    return urgencyCheck
  }

  return {
    detected: false,
    type: null,
    severity: 'low',
    explanation: '',
    suggestedAction: 'pause',
  }
}

/**
 * Detect panic language
 */
function detectPanicLanguage(
  currentMessage: string,
  recentMessages: MessageContext[]
): FallibilityDetection {
  const panicPatterns = [
    /\b(wait|stop|don'?t|hold on|actually|never mind|cancel|abort|undo)\b/gi,
    /\b(no|wrong|not that|that's not|incorrect)\b/gi,
    /\b(urgent|asap|immediately|right now|emergency)\b/gi,
  ]

  const lowerMessage = currentMessage.toLowerCase()
  
  for (const pattern of panicPatterns) {
    if (pattern.test(lowerMessage)) {
      const matches = lowerMessage.match(pattern)
      const panicWords = matches || []
      
      // Check if this is a true panic (not just casual language)
      const isTruePanic = panicWords.some(word => 
        ['wait', 'stop', "don't", 'cancel', 'abort', 'undo', 'wrong', 'no'].includes(word.toLowerCase())
      )

      if (isTruePanic) {
        return {
          detected: true,
          type: 'panic',
          severity: 'critical',
          explanation: `I detected words like "${panicWords.join(', ')}" which suggest you want to stop or change something. Let me pause to make sure I understand correctly.`,
          suggestedAction: 'pause',
          clarificationQuestion: 'Do you want me to stop what I\'m doing, or did you mean something else?',
          clarificationOptions: [
            { label: 'Yes, stop everything', value: 'stop_all' },
            { label: 'No, continue', value: 'continue' },
            { label: 'Let me clarify', value: 'clarify' },
          ],
        }
      }
    }
  }

  return { detected: false, type: null, severity: 'low', explanation: '', suggestedAction: 'pause' }
}

/**
 * Detect contradictions
 */
async function detectContradictions(
  currentMessage: string,
  recentMessages: MessageContext[]
): Promise<FallibilityDetection> {
  if (recentMessages.length < 2) {
    return { detected: false, type: null, severity: 'low', explanation: '', suggestedAction: 'pause' }
  }

  const openai = getOpenAIClient()

  // Use LLM to detect contradictions
  const prompt = `Analyze if this new message contradicts previous messages. Look for:
- Direct contradictions (saying opposite things)
- Intent reversals (changing what was asked)
- Conflicting instructions

Previous messages:
${recentMessages.slice(-5).map(m => `- ${m.message}`).join('\n')}

New message: "${currentMessage}"

Return JSON:
{
  "contradicts": true/false,
  "type": "direct" | "intent_reversal" | "conflicting_instruction" | null,
  "explanation": "brief explanation",
  "severity": "low" | "medium" | "high" | "critical"
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: 'You are a contradiction detection system. Be conservative - only flag clear contradictions.' },
        { role: 'user', content: prompt },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const result = JSON.parse(response.choices[0]?.message?.content || '{}')

    if (result.contradicts) {
      return {
        detected: true,
        type: 'contradiction',
        severity: result.severity || 'high',
        explanation: result.explanation || 'I noticed this message seems to contradict something you said earlier.',
        suggestedAction: 'pause',
        clarificationQuestion: 'This seems to contradict what you said earlier. Which instruction should I follow?',
        clarificationOptions: [
          { label: 'Follow the new instruction', value: 'new', explanation: 'Use the most recent message' },
          { label: 'Follow the previous instruction', value: 'previous', explanation: 'Use the earlier message' },
          { label: 'Let me clarify both', value: 'clarify', explanation: 'I\'ll ask for clarification' },
        ],
      }
    }
  } catch (error) {
    console.warn('Contradiction detection failed:', error)
  }

  // Fallback: Simple heuristic check
  const lowerCurrent = currentMessage.toLowerCase()
  const lowerRecent = recentMessages.slice(-3).map(m => m.message.toLowerCase()).join(' ')

  // Check for direct opposites
  const opposites = [
    ['send', 'don\'t send'],
    ['yes', 'no'],
    ['do', 'don\'t'],
    ['execute', 'cancel'],
  ]

  for (const [positive, negative] of opposites) {
    if (lowerRecent.includes(positive) && lowerCurrent.includes(negative)) {
      return {
        detected: true,
        type: 'contradiction',
        severity: 'high',
        explanation: `I noticed you said "${positive}" earlier but now "${negative}". Let me pause to confirm.`,
        suggestedAction: 'pause',
        clarificationQuestion: 'Which instruction should I follow?',
        clarificationOptions: [
          { label: 'The new one', value: 'new' },
          { label: 'The previous one', value: 'previous' },
        ],
      }
    }
  }

  return { detected: false, type: null, severity: 'low', explanation: '', suggestedAction: 'pause' }
}

/**
 * Detect intent reversals
 */
function detectIntentReversal(
  currentMessage: string,
  recentMessages: MessageContext[]
): FallibilityDetection {
  if (recentMessages.length < 2) {
    return { detected: false, type: null, severity: 'low', explanation: '', suggestedAction: 'pause' }
  }

  // Check if mode changed from EXECUTE to THINK/PREPARE
  const lastExecuteMessage = recentMessages
    .slice()
    .reverse()
    .find(m => m.mode === 'EXECUTE')

  if (lastExecuteMessage) {
    const lowerCurrent = currentMessage.toLowerCase()
    
    // Check for reversal indicators
    if (lowerCurrent.includes('actually') || 
        lowerCurrent.includes('wait') ||
        lowerCurrent.includes('hold on') ||
        lowerCurrent.includes('never mind')) {
      return {
        detected: true,
        type: 'intent_reversal',
        severity: 'high',
        explanation: 'I noticed you asked me to execute something, but now you\'re saying "wait" or "actually". Let me pause to confirm.',
        suggestedAction: 'pause',
        clarificationQuestion: 'Do you want me to cancel the execution?',
        clarificationOptions: [
          { label: 'Yes, cancel', value: 'cancel' },
          { label: 'No, continue', value: 'continue' },
        ],
      }
    }
  }

  return { detected: false, type: null, severity: 'low', explanation: '', suggestedAction: 'pause' }
}

/**
 * Detect ambiguous pronouns
 */
function detectAmbiguousPronouns(
  currentMessage: string,
  recentMessages: MessageContext[]
): FallibilityDetection {
  const ambiguousPronouns = ['that', 'it', 'this', 'the thing', 'the one', 'those']
  const lowerMessage = currentMessage.toLowerCase()

  // Check if message contains ambiguous pronouns without clear referents
  const hasAmbiguousPronoun = ambiguousPronouns.some(pronoun => {
    const regex = new RegExp(`\\b${pronoun}\\b`, 'gi')
    return regex.test(lowerMessage)
  })

  if (hasAmbiguousPronoun && recentMessages.length > 0) {
    // Check if referent is clear from context
    const lastMessage = recentMessages[recentMessages.length - 1]
    const isClear = checkReferentClarity(currentMessage, lastMessage.message)

    if (!isClear) {
      return {
        detected: true,
        type: 'ambiguous',
        severity: 'medium',
        explanation: `I'm not entirely sure what "${ambiguousPronouns.find(p => lowerMessage.includes(p))}" refers to. Let me clarify to avoid mistakes.`,
        suggestedAction: 'clarify',
        clarificationQuestion: 'Could you be more specific about what you\'re referring to?',
      }
    }
  }

  return { detected: false, type: null, severity: 'low', explanation: '', suggestedAction: 'pause' }
}

/**
 * Check if referent is clear from context
 */
function checkReferentClarity(currentMessage: string, lastMessage: string): boolean {
  // Simple heuristic: if last message mentions a specific thing, referent might be clear
  const lastMessageLower = lastMessage.toLowerCase()
  const currentLower = currentMessage.toLowerCase()

  // Check if current message action matches last message subject
  const actionVerbs = ['send', 'create', 'delete', 'update', 'schedule', 'cancel']
  const hasAction = actionVerbs.some(verb => currentLower.includes(verb))

  // If there's an action verb and last message has a clear subject, might be OK
  if (hasAction && lastMessageLower.length > 10) {
    return true // Assume clear enough
  }

  return false
}

/**
 * Detect emotional urgency
 */
function detectEmotionalUrgency(
  currentMessage: string,
  recentMessages: MessageContext[]
): FallibilityDetection {
  const urgencyPatterns = [
    /\b(urgent|asap|immediately|right now|emergency|critical|now|hurry)\b/gi,
    /!{2,}/g, // Multiple exclamation marks
    /\b(must|have to|need to|required)\b.*\b(now|immediately|asap)\b/gi,
  ]

  const lowerMessage = currentMessage.toLowerCase()
  let urgencyScore = 0

  for (const pattern of urgencyPatterns) {
    if (pattern.test(lowerMessage)) {
      urgencyScore++
    }
  }

  // Check for execution intent with urgency
  const hasExecutionIntent = /\b(send|execute|do|create|schedule)\b/gi.test(lowerMessage)
  
  if (urgencyScore >= 2 && hasExecutionIntent) {
    return {
      detected: true,
      type: 'emotional_urgency',
      severity: 'high',
      explanation: 'I notice you\'re expressing urgency. When things are urgent, it\'s especially important to get them right. Let me confirm the details before proceeding.',
      suggestedAction: 'clarify',
      clarificationQuestion: 'I want to make sure I understand correctly. Can you confirm the details?',
      clarificationOptions: [
        { label: 'Yes, proceed', value: 'proceed' },
        { label: 'Let me review', value: 'review' },
      ],
    }
  }

  return { detected: false, type: null, severity: 'low', explanation: '', suggestedAction: 'pause' }
}

/**
 * Get recent messages from conversation
 */
async function getRecentMessages(userId: string, limit: number = 10): Promise<MessageContext[]> {
  const supabase = await createClient()

  try {
    // Get recent conversation turns
    const { data: turns } = await supabase
      .from('conversation_turns')
      .select('message, created_at, metadata')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit)

    if (!turns) {
      return []
    }

    return turns.map(t => ({
      message: t.message,
      timestamp: t.created_at,
      mode: t.metadata?.routerOutput?.mode,
      intent: t.metadata?.intent,
    })).reverse() // Oldest first
  } catch (error) {
    console.warn('Failed to get recent messages:', error)
    return []
  }
}

/**
 * Handle fallibility detection - pause execution and request clarification
 */
export async function handleFallibilityDetection(
  userId: string,
  detection: FallibilityDetection,
  currentAction?: any
): Promise<{
  paused: boolean
  message: string
  clarificationQuestion?: string
  clarificationOptions?: Array<{ label: string; value: string; explanation?: string }>
}> {
  if (!detection.detected) {
    return { paused: false, message: '' }
  }

  // Auto-pause for critical/high severity
  if (detection.severity === 'critical' || detection.severity === 'high') {
    return {
      paused: true,
      message: detection.explanation,
      clarificationQuestion: detection.clarificationQuestion,
      clarificationOptions: detection.clarificationOptions,
    }
  }

  // For medium/low, still pause but less urgent
  return {
    paused: true,
    message: detection.explanation,
    clarificationQuestion: detection.clarificationQuestion,
    clarificationOptions: detection.clarificationOptions,
  }
}
