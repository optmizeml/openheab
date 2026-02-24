/**
 * Actionability Classifier
 * 
 * PHASE 1: Classify actionability (content-only vs plan vs execute)
 * 
 * Determines if a task is:
 * - pure_content: Just generate content, no planning needed
 * - plan_only: Planning/drafting, no execution
 * - requires_external_action: Needs real-world actions
 */

export type ActionabilityType = 'pure_content' | 'plan_only' | 'requires_external_action'

export interface ActionabilityClassification {
  type: ActionabilityType
  confidence: number
  reasoning: string
}

/**
 * Content-only keywords that force pure_content
 */
const PURE_CONTENT_KEYWORDS = [
  'write', 'draft', 'create', 'generate', 'compose', 'author',
  'script', 'copy', 'content', 'article', 'blog', 'post', 'essay',
  'story', 'narrative', 'fiction', 'poem', 'song', 'lyrics',
  'email draft', 'message draft', 'letter', 'memo', 'report',
  'explain', 'describe', 'summarize', 'break down', 'outline',
  'analyze', 'analysis', 'evaluate', 'assess', 'review', 'examine',
  'study', 'research', 'investigate', 'explore', 'understand',
  'brainstorm', 'ideate', 'ideas', 'suggestions', 'recommendations',
  'rewrite', 'edit', 'revise', 'refine', 'polish',
]

/**
 * Planning keywords that force plan_only
 */
const PLAN_ONLY_KEYWORDS = [
  'plan', 'strategy', 'approach', 'method', 'process', 'workflow',
  'roadmap', 'timeline', 'schedule draft', 'agenda',
  'campaign plan', 'outreach plan', 'marketing plan',
  'draft plan', 'create plan', 'make plan',
]

/**
 * Execution keywords that force requires_external_action
 */
const EXECUTION_KEYWORDS = [
  'send', 'post', 'submit', 'apply', 'book', 'schedule',
  'message', 'call', 'text', 'dm', 'tweet', 'publish',
  'share', 'invite', 'create account', 'sign up', 'register',
  'upload', 'download', 'delete', 'update', 'modify',
  'execute', 'run', 'perform', 'do it', 'make it happen',
  'go ahead', 'proceed', 'action', 'take action',
]

/**
 * Classify actionability from intent text
 */
export function classifyActionability(intentText: string): ActionabilityClassification {
  const lowerText = intentText.toLowerCase()
  
  // Check for execution keywords first (highest priority)
  const hasExecutionKeyword = EXECUTION_KEYWORDS.some(keyword => {
    const regex = new RegExp(`\\b${keyword}\\b`, 'i')
    return regex.test(lowerText)
  })
  
  // Check if execution keyword is in descriptive context (e.g., "script to send")
  const isDescriptiveExecution = hasExecutionKeyword && (
    lowerText.includes('script to') ||
    lowerText.includes('plan to') ||
    lowerText.includes('draft to') ||
    lowerText.includes('copy to') ||
    lowerText.includes('content to')
  )
  
  // If execution keyword is descriptive, it's not actual execution
  if (isDescriptiveExecution) {
    // Check for planning keywords
    const hasPlanKeyword = PLAN_ONLY_KEYWORDS.some(keyword => {
      const regex = new RegExp(`\\b${keyword}\\b`, 'i')
      return regex.test(lowerText)
    })
    
    if (hasPlanKeyword) {
      return {
        type: 'plan_only',
        confidence: 0.9,
        reasoning: 'Planning/drafting task with descriptive execution language',
      }
    }
    
    // Otherwise, it's content
    return {
      type: 'pure_content',
      confidence: 0.9,
      reasoning: 'Content generation task with descriptive execution language',
    }
  }
  
  // If has execution keyword and not descriptive, it's execution
  if (hasExecutionKeyword) {
    return {
      type: 'requires_external_action',
      confidence: 0.95,
      reasoning: 'Contains explicit execution verb',
    }
  }
  
  // Check for planning keywords
  const hasPlanKeyword = PLAN_ONLY_KEYWORDS.some(keyword => {
    const regex = new RegExp(`\\b${keyword}\\b`, 'i')
    return regex.test(lowerText)
  })
  
  if (hasPlanKeyword) {
    return {
      type: 'plan_only',
      confidence: 0.9,
      reasoning: 'Contains planning keyword',
    }
  }
  
  // Check for content keywords
  const hasContentKeyword = PURE_CONTENT_KEYWORDS.some(keyword => {
    const regex = new RegExp(`\\b${keyword}\\b`, 'i')
    return regex.test(lowerText)
  })
  
  if (hasContentKeyword) {
    return {
      type: 'pure_content',
      confidence: 0.9,
      reasoning: 'Contains content generation keyword',
    }
  }
  
  // Default to pure_content (safe default)
  return {
    type: 'pure_content',
    confidence: 0.7,
    reasoning: 'No clear actionability signal, defaulting to content',
  }
}
