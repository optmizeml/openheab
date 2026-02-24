/**
 * PHASE 1: "NEVER WRONG" Task Filter
 * 
 * Deterministic Task Type Filter and Mode Guard
 * 
 * NON-NEGOTIABLE LAWS:
 * 1) THINK mode must feel exactly like ChatGPT: instant useful output, no execution language, no queue UI.
 * 2) EXECUTE requires explicit action verbs + named targets + approvals when required.
 * 3) Never claim execution without proof anchors.
 * 4) No dead ends: always a completion path.
 * 5) Performance: THINK perceived first token fast; avoid unnecessary model calls.
 */

export type TaskType = 'content' | 'writing' | 'analysis' | 'execution' | 'ambiguous'
export type FilteredMode = 'THINK' | 'PREPARE' | 'EXECUTE' | 'CLARIFY'

export interface TaskFilterResult {
  taskType: TaskType
  mode: FilteredMode
  confidence: number
  reasoning: string
  requiresClarification: boolean
  clarificationQuestion?: string
  clarificationOptions?: Array<{ label: string; value: string; explanation: string }>
  executionVerbs?: string[]
  namedTargets?: string[]
  missingTargets?: string[]
}

/**
 * PHASE 1: Task-type veto rules
 * These keywords ALWAYS force THINK mode, regardless of other signals
 */
const VETO_KEYWORDS_THINK = [
  'script', 'copy', 'outline', 'rewrite', 'summarize', 'explain', 'brainstorm',
  'draft', 'write', 'create', 'generate', 'compose', 'author', 'pen',
  'content', 'article', 'blog', 'essay', 'story', 'narrative',
  'fiction', 'poem', 'song', 'lyrics', 'email draft', 'message draft',
  'letter', 'memo', 'report', 'presentation', 'slides', 'deck', 'pitch',
  'proposal draft', 'structure', 'framework', 'template',
  // Note: 'post' removed - it can be both content (noun) and execution (verb)
  // Execution verbs take priority when used as verbs (e.g., "post this" = execution)
]

/**
 * Content/writing/analysis keywords that MUST route to THINK mode
 */
const CONTENT_KEYWORDS = [
  // Writing
  'write', 'draft', 'create', 'generate', 'compose', 'author', 'pen',
  'script', 'copy', 'content', 'article', 'blog', 'post', 'essay',
  'story', 'narrative', 'fiction', 'poem', 'song', 'lyrics',
  'email draft', 'message draft', 'letter', 'memo', 'report',
  
  // Analysis
  'analyze', 'analysis', 'evaluate', 'assess', 'review', 'examine',
  'study', 'research', 'investigate', 'explore', 'understand',
  'explain', 'describe', 'summarize', 'break down', 'outline',
  
  // Planning
  'plan', 'strategy', 'approach', 'method', 'process', 'workflow',
  'roadmap', 'timeline', 'schedule draft', 'agenda',
  
  // Brainstorming
  'brainstorm', 'ideate', 'ideas', 'suggestions', 'recommendations',
  'options', 'alternatives', 'possibilities', 'concepts',
  
  // Content types
  'presentation', 'slides', 'deck', 'pitch', 'proposal draft',
  'outline', 'structure', 'framework', 'template',
]

/**
 * Execution verbs that REQUIRE EXECUTE mode (with named targets)
 */
const EXECUTION_VERBS = [
  'send', 'post', 'submit', 'apply', 'book', 'schedule',
  'message', 'call', 'text', 'dm', 'tweet', 'publish',
  'share', 'invite', 'create account', 'sign up', 'register',
  'upload', 'download', 'delete', 'update', 'modify',
  'execute', 'run', 'perform', 'do it', 'make it happen',
  'go ahead', 'proceed', 'action', 'take action',
  'email', // "email the client" = execution verb
  'create', 'set up', 'fill out', // "create calendar event", "set up a meeting", "fill out this form"
]

/**
 * Named target patterns (required for EXECUTE mode)
 */
const TARGET_PATTERNS = {
  recipient: [
    'to', 'recipient', 'send to', 'email to', 'message to',
    'contact', 'person', 'people', 'team', 'client', 'customer',
  ],
  platform: [
    'on', 'via', 'through', 'using', 'platform', 'service',
    'linkedin', 'twitter', 'facebook', 'instagram', 'slack',
    'gmail', 'outlook', 'calendar', 'github', 'shopify',
  ],
  website: [
    'website', 'site', 'url', 'link', 'page', 'portal',
  ],
  jobBoard: [
    'indeed', 'linkedin jobs', 'glassdoor', 'monster', 'ziprecruiter',
    'job board', 'job site', 'careers page',
  ],
  calendar: [
    'calendar', 'meeting', 'event', 'appointment', 'call',
    'attendees', 'participants',
  ],
}

/**
 * Deterministic task type filter
 * 
 * Uses pattern matching (no LLM calls) for trust-critical routing
 */
export function filterTaskType(message: string): TaskFilterResult {
  const lowerMessage = message.toLowerCase().trim()
  
  // Step 1: Check for execution verbs FIRST (before content keywords and veto rules)
  // This ensures "send email" is treated as execution, not content
  const executionVerbs = EXECUTION_VERBS.filter(verb => {
    const verbLower = verb.toLowerCase()
    if (!lowerMessage.includes(verbLower)) return false
    
    // Special handling for "create" - content/planning objects => THINK/PREPARE, not execution
    // "create a blog post" => THINK, "create a plan" => PREPARE, "create calendar event" => EXECUTE
    if (verbLower === 'create') {
      // "blog post" / "post about" / "outreach plan" / "campaign plan" etc. => content/planning, not execution
      const createContentOrPlanning =
        /\bcreate\s+(a|an|the|my|your|our|their|this|that)?\s*(blog\s+post|blog\s+post\s+about|post\s+about|presentation|slides|newsletter|outline|article|essay|story|draft|letter|memo|report|deck|pitch|proposal|narrative|copy|plan|strategy|roadmap|timeline|workflow|campaign\s+plan|outreach\s+plan|marketing\s+plan|content\s+plan|approach|method|framework|project\s+structure|structure\s+for|template|white\s+paper|position\s+paper|documentation|agenda|concepts|example)\b/i.test(message) ||
        /\bcreate\s+(a|an|the|my|your|our|their|this|that)?\s*(?:\w+\s+)*script\b/i.test(message) ||
        /\bcreate\s+(a|an|the|my|your|our|their|this|that)?\s*(?:\w+\s+)*copy\b/i.test(message) ||
        /\bcreate\s+(a|an|the|my|your|our|their|this|that)?\s*(?:\w+\s+)*content\b/i.test(message) ||
        /\bcreate\s+(a|an|the|my|your|our|their|this|that)?\s*(?:\w+\s+)*email\b/i.test(message) ||
        /\bcreate\s+(a|an|the|my|your|our|their|this|that)?\s*(?:\w+\s+)*plan\b/i.test(message)
      if (createContentOrPlanning) return false
    }

    // Special handling for "post" - content noun (blog post, social post) vs execution verb (post on LinkedIn)
    if (verbLower === 'post') {
      const postAsContentNoun = /\b(blog|social\s+media|create|write|draft|generate|content)\s+post\b/i.test(message) ||
        /\bpost\s+about\b/i.test(message) ||
        /\b(a|an|the|my|your|our|their)\s+post\s+(about|for|on)\b/i.test(message)
      if (postAsContentNoun) return false
    }

    // Special handling for "email" - it can be both noun and verb
    // "draft an email" = content (noun), "email the client" = execution (verb)
    if (verbLower === 'email') {
      // Check if "email" appears as a noun (content) - "draft an email", "write a professional email", "create an email"
      // Pattern: [content verb] + [article] + [optional adjective] + "email" = noun
      const emailAsNoun = /\b(draft|write|create|generate|compose|author|pen|prepare|make|build|design|develop)\s+(a|an|the|this|that|my|your|our|their)\s+(\w+\s+)?email\b/i.test(message) ||
                          /\b(draft|write|create|generate|compose|author|pen|prepare|make|build|design|develop)\s+(a|an|the|this|that|my|your|our|their)?\s+\w+\s+email\b/i.test(message) // "draft a professional email"
      // Check if "email" appears as a verb (execution) - "email the client", "email to", "email them"
      const emailAsVerb = /\bemail\s+(the|my|your|our|their|a|an|this|that|to|them|him|her|us)\b/i.test(message) ||
                          /^\s*email\s+/i.test(message) || // Starts with "email"
                          /\b(please|can you|will you|I want you to|I need you to)\s+email\b/i.test(message)
      
      // Only treat as execution verb if it's clearly used as a verb
      // If it's used as a noun (content), exclude it from execution verbs
      if (emailAsNoun && !emailAsVerb) {
        return false // "email" is a noun, not an execution verb
      }
      // If emailAsVerb is true, continue to check primary action patterns below
    }
    
    // Check if verb appears as a noun (content) rather than a verb (execution)
    // Pattern: "a/the/an [adjective]? [verb]" = noun, not verb (e.g., "draft a post", "create a professional email")
    const nounPatterns = [
      new RegExp(`(a|an|the|this|that|my|your|our|their)\\s+\\w*\\s*${verbLower}\\s+(for|to|that|which|what)`, 'i'), // "a post for", "the professional email to"
      new RegExp(`(write|draft|create|generate|compose|author|pen)\\s+(a|an|the|this|that|my|your|our|their)?\\s*\\w*\\s*${verbLower}\\s+(for|to|that|which|what|that|introduces|explains)`, 'i'), // "write a post for", "draft a professional email that introduces"
    ]
    
    // If verb appears as a noun (content), it's not execution intent
    if (nounPatterns.some(pattern => pattern.test(message))) {
      return false
    }
    
    // Check if verb appears in a content-description context (e.g., "script to send", "email to share")
    // These patterns indicate the verb describes the purpose, not the action
    // Pattern: [content noun] + "to" + [verb] = description (e.g., "script to send")
    const descriptionPatterns = [
      new RegExp(`(script|email|content|draft|post|message|plan|proposal|document|letter|memo|report|presentation|deck|pitch|article|blog|essay|story|narrative|poem|song|lyrics)\\s+to\\s+${verbLower}`, 'i'),
      new RegExp(`(for|that|which|what)\\s+(you|I|we|they)\\s+(can|will|should|might)\\s+${verbLower}`, 'i'),
      new RegExp(`(that|which)\\s+${verbLower}`, 'i'),
    ]
    
    // If verb appears in description context, it's not an execution intent
    if (descriptionPatterns.some(pattern => pattern.test(message))) {
      return false
    }
    
    // Check if verb appears as the primary action (e.g., "send this", "post that", "send email to")
    // Pattern: [verb] + [object] = execution (e.g., "send email", "post on")
    const primaryActionPatterns = [
      new RegExp(`^${verbLower}\\s+`, 'i'), // Starts with verb
      new RegExp(`\\s+${verbLower}\\s+(this|that|it|the|a|an|email|message|post|application|meeting|call|tweet|publish|share|invite|upload|download|delete|update|modify)`, 'i'), // Verb before object
      new RegExp(`(please|can you|will you|I want you to|I need you to)\\s+${verbLower}`, 'i'), // Explicit request
      new RegExp(`${verbLower}\\s+(to|on|via|through|using|with|for)\\s+`, 'i'), // Verb + preposition (e.g., "send to", "post on")
    ]
    
    // If verb appears as primary action, it's execution intent
    return primaryActionPatterns.some(pattern => pattern.test(message))
  })
  
  // Step 2: Check for content/writing/analysis keywords
  // Exclude words that appear as verbs (e.g., "email the client" = execution, not content)
  // Check content keywords independently - they can coexist with execution verbs in some cases
  const hasContentKeywords = CONTENT_KEYWORDS.some(keyword => {
    const keywordLower = keyword.toLowerCase()
    if (!lowerMessage.includes(keywordLower)) return false
    
    // If keyword appears as a verb (before object), it's not content
    // e.g., "email the client" = execution, "draft an email" = content
    const verbPatterns = [
      new RegExp(`^${keywordLower}\\s+(the|my|your|our|their|a|an|this|that|it)`, 'i'), // "email the", "post this"
      new RegExp(`\\s+${keywordLower}\\s+(the|my|your|our|their|a|an|this|that|it|to|on|via)`, 'i'), // " ... email the", " ... post on"
    ]
    
    // If keyword appears as verb, exclude it from content keywords
    if (verbPatterns.some(pattern => pattern.test(message))) {
      return false
    }
    
    return true
  })
  
  
  // Step 3: Check for named targets
  const namedTargets: string[] = []
  const missingTargets: string[] = []
  
  // Check recipient patterns
  // Also check for "the [noun]" or "my/your/our [noun]" after execution verbs (e.g., "email the client", "message the team")
  // But exclude generic words like "email", "message", "application" when they're the object, not the target
  // Also exclude "for [noun]" in content contexts (e.g., "draft an email for my client" = content, not target)
  const hasRecipient = TARGET_PATTERNS.recipient.some(pattern => {
    const patternLower = pattern.toLowerCase()
    // Exclude if pattern is just "email" or "message" as they might be the object (e.g., "send email" = no target)
    if (patternLower === 'email' || patternLower === 'message') {
      // Only match if it's clearly a target (e.g., "email to", "message to", "send email to")
      return /(email|message)\s+to\s+/.test(lowerMessage) || /\bto\s+(email|message)\b/.test(lowerMessage)
    }
    // "to" is a target indicator, but only if it's followed by something (e.g., "send to john", not just "submit application")
    if (patternLower === 'to') {
      // "to" must be followed by a word to be a target (e.g., "to john", "to Indeed")
      return /\bto\s+\w+/.test(lowerMessage)
    }
    return lowerMessage.includes(patternLower)
  }) || /@\w+|[\w.-]+@[\w.-]+/.test(message) || // Email pattern (actual email addresses)
  /\b(email|message|call|text|dm|tweet|publish|share|invite)\s+(the|my|your|our|their|a|an)\s+\w+/.test(lowerMessage) // "email the client", "message the team"
  
  // Check platform patterns (only if specific platform mentioned, not generic "platform")
  const hasPlatform = TARGET_PATTERNS.platform.some(pattern => {
    const patternLower = pattern.toLowerCase()
    // Exclude generic "platform", "service" unless there's a specific platform name
    if (patternLower === 'platform' || patternLower === 'service') {
      return /\b(on|via|through|using)\s+(a|an|the|my|your|our|their)\s+(platform|service)/.test(lowerMessage)
    }
    // Specific platforms (linkedin, twitter, etc.) are always targets
    const specificPlatforms = ['linkedin', 'twitter', 'facebook', 'instagram', 'slack', 'gmail', 'outlook', 'calendar', 'github', 'shopify']
    if (specificPlatforms.includes(patternLower)) {
      // Platform name is a target (e.g., "LinkedIn", "Twitter")
      return lowerMessage.includes(patternLower)
    }
    // Prepositions like "on", "via", "through", "using" are targets only if followed by a platform name
    // e.g., "post on LinkedIn" = target, "submit application" = not a target (application is the object)
    if (['on', 'via', 'through', 'using'].includes(patternLower)) {
      // Must be followed by a platform name (not generic words like "application", "meeting")
      return new RegExp(`\\b${patternLower}\\s+(linkedin|twitter|facebook|instagram|slack|gmail|outlook|calendar|github|shopify)`, 'i').test(message)
    }
    return false
  })
  
  // Check website patterns (only if specific website mentioned, not generic "website")
  const hasWebsite = /https?:\/\//.test(message) || // URL pattern
  TARGET_PATTERNS.website.some(pattern => {
    const patternLower = pattern.toLowerCase()
    // Exclude generic "website", "site" unless there's a specific reference (e.g., "on my website", "to the site")
    if (patternLower === 'website' || patternLower === 'site') {
      return /\b(on|to|via|through|using)\s+(my|your|our|their|the|a|an)\s+(website|site)/.test(lowerMessage)
    }
    return lowerMessage.includes(patternLower)
  })
  
  // Check job board patterns (only if specific job board mentioned)
  const hasJobBoard = TARGET_PATTERNS.jobBoard.some(pattern =>
    lowerMessage.includes(pattern.toLowerCase())
  )
  
  // Check calendar patterns (only if specific calendar/meeting context with target)
  // "book meeting" = no target, "book meeting with Sarah" = has target
  const hasCalendar = (TARGET_PATTERNS.calendar.some(pattern => {
    const patternLower = pattern.toLowerCase()
    // "meeting" or "event" alone is not a target - need "with [person]" or "on [platform]"
    if (patternLower === 'meeting' || patternLower === 'event') {
      return /\b(meeting|event)\s+(with|on|at|for)\s+/.test(lowerMessage)
    }
    // "call" alone is not a target - need "call [person]" or "call on [platform]"
    if (patternLower === 'call') {
      // Only match if "call" is followed by a target (e.g., "call the client", "call on Zoom")
      return /\bcall\s+(the|my|your|our|their|a|an)\s+\w+\s+(on|at|with|for)/.test(lowerMessage) || /\bcall\s+on\s+/.test(lowerMessage)
    }
    // Other calendar words (appointment, schedule) need context
    if (patternLower === 'appointment' || patternLower === 'schedule') {
      return /\b(appointment|schedule)\s+(with|on|at|for)\s+/.test(lowerMessage)
    }
    return false
  })) || /\b(book|schedule)\s+(a|an|the|my|your|our|their)\s+(meeting|event|appointment|call)\s+(with|on|at|for)\s+/.test(lowerMessage)
    || /\b(create|add|set up)\s+(a|an|the|my|your|our|their)?\s*(calendar\s+)?(event|meeting)\b/i.test(lowerMessage)
  
  // Refine recipient detection: "for [noun]" in content contexts = purpose, not target
  // e.g., "draft an email for my client" = content purpose, not target
  if (hasRecipient) {
    // If "for" appears in content context (hasContentKeywords, no execution verbs), it's purpose, not target
    if (lowerMessage.includes('for ') && hasContentKeywords && executionVerbs.length === 0) {
      // "for" in content context = purpose, not target - don't add recipient
    } else {
      namedTargets.push('recipient')
    }
  }
  if (hasPlatform) namedTargets.push('platform')
  if (hasWebsite) namedTargets.push('website')
  if (hasJobBoard) namedTargets.push('jobBoard')
  if (hasCalendar) namedTargets.push('calendar')
  const hasForm = /\bform\b/i.test(lowerMessage) && executionVerbs.some(v => v.toLowerCase() === 'fill out')
  if (hasForm) namedTargets.push('form')
  
  // Step 4: Determine task type and mode
  let taskType: TaskType = 'ambiguous'
  let mode: FilteredMode | undefined = undefined
  let confidence: number = 0.5
  let reasoning: string = 'Processing request...'
  let requiresClarification = false
  let clarificationQuestion: string | undefined
  let clarificationOptions: Array<{ label: string; value: string; explanation: string }> | undefined

  // Rule 0a: Analysis-first phrases => THINK (evaluate/recommend/explain/analyze + strategy/approach/situation — no execution)
  const analysisVerbPatterns = [
    /\b(evaluate|assess|recommend|explain|analyze|review|examine)\s+(this|that|the|a|an)?\s*(strategy|approach|situation|data|problem|concept)\b/i,
    /\b(review|break down|interpret|summarize)\s+(this|that|the|these|those)\s+\w+/i, // "review this document", "break down this concept"
    /\b(what does this mean|what do these mean)\b/i,
    /\b(help me plan|think through|brainstorm)\b/i,
    /\b(explain|outline)\s+(how to|the process)\b/i, // "explain how to send emails" => THINK
  ]
  const isExplainOrOutline = /\b(explain|outline)\s+(how to|the process)\b/i.test(lowerMessage)
  const isAnalysisFirst = (analysisVerbPatterns.some(p => p.test(lowerMessage)) && executionVerbs.length === 0) || isExplainOrOutline
  if (isAnalysisFirst) {
    taskType = 'content'
    mode = 'THINK'
    confidence = 0.95
    reasoning = 'Analysis or advice request detected. Routing to THINK mode.'
  }
  
  // Rule 0: Planning requests => PREPARE (highest priority, before content keywords)
  // BUT: Analysis keywords like "understand", "explain", "analyze" should route to THINK, not PREPARE
  // BUT: "help me plan" is ambiguous - treat as content (THINK) unless explicitly "create a plan"
  // Check for planning-specific keywords that should route to PREPARE mode
  // BUT: "campaign" in content context (e.g., "create content for campaign") should be THINK, not PREPARE
  const planningKeywords = ['strategy', 'outreach plan', 'outreach sequence', 'steps to', 'roadmap', 'timeline', 'workflow']
  const hasPlanningIntent = planningKeywords.some(keyword => {
    const keywordLower = keyword.toLowerCase()
    // Check if keyword appears as a standalone word or in planning context
    const regex = new RegExp(`\\b${keywordLower.replace(/\s+/g, '\\s+')}\\b`, 'i')
    return regex.test(lowerMessage)
  })
  
  // Special handling for "campaign" - only route to PREPARE if it's a planning action
  // "create a campaign plan", "draft a campaign plan" => PREPARE, "create content for campaign" => THINK
  const hasCampaignKeyword = /\bcampaign\b/i.test(lowerMessage)
  const isCampaignPlanning = hasCampaignKeyword && (
    /\b(create|develop|design|build|organize|structure|outline|prepare|arrange|layout|architect|plan|draft|make)\s+(a|an|the|my|your|our|their|this|that)?\s*campaign\s+(plan|strategy|roadmap|timeline|workflow|approach|method|system|solution|implementation|schedule|framework)\b/i.test(lowerMessage) ||
    /\bplan\s+(a|an|the|my|your|our|their|this|that)?\s*campaign\b/i.test(lowerMessage) ||
    /\b(create|draft|make)\s+(a|an|the|my|your|our|their|this|that)?\s*campaign\s+plan\b/i.test(lowerMessage)
  )
  
  // Special handling for "plan" - only route to PREPARE if it's clearly a planning action
  // "create a plan", "develop a plan", "make a plan", "plan 1", "plan a campaign" => PREPARE
  // "help me plan", "how to plan", "explain planning" => THINK (content/advice)
  const hasPlanKeyword = /\bplan\b/i.test(lowerMessage)
  const isPlanningAction = hasPlanKeyword && (
    /\b(create|develop|make|build|design|organize|structure|outline|prepare|arrange|layout|architect|draft)\s+(a|an|the|my|your|our|their|this|that)?\s*(?:\w+\s+)*plan\b/i.test(lowerMessage) ||
    /\bplan\s+(a|an|the|my|your|our|their|this|that)\s+\w+/i.test(lowerMessage) ||
    /\bplan\s+\d+/i.test(lowerMessage) // "plan 1", "plan 2" => PREPARE
  )
  
  // Check for "process" but only in planning context (e.g., "plan the process", "create a process")
  // NOT in analysis context (e.g., "understand this process", "explain the process")
  const hasProcessInPlanningContext = /\b(plan|create|develop|design|build|organize|structure|outline|prepare|arrange|layout|architect)\s+(a|an|the|my|your|our|their|this|that)?\s*process\b/i.test(lowerMessage)
  const hasProcessInAnalysisContext = /\b(understand|explain|analyze|describe|study|research|investigate|explore|examine|review|evaluate|assess)\s+(a|an|the|my|your|our|their|this|that)?\s*process\b/i.test(lowerMessage)
  
  // Also check for "create/develop/design + planning noun" patterns (planning action, not content)
  const planningActionPatterns = [
    /\b(create|develop|design|build|organize|structure|outline|prepare|arrange|layout|architect)\s+(a|an|the|my|your|our|their|this|that)?\s*(plan|strategy|campaign|roadmap|timeline|workflow|approach|method|system|solution|implementation|schedule|framework|project)\b/i,
    /\b(develop|create)\s+(a|an|the)?\s*\w*\s*strategic\s+plan\b/i, // "develop a strategic plan for entering new markets"
    /\bplan\s+(a|an|the|my|your|our|their|this|that)?\s+\w+/i, // "plan a campaign", "plan my content"
    /\bstructure\s+(a|an|the|my|your|our|their|this|that)?\s*project\b/i, // "structure a project"
  ]
  const hasPlanningAction = planningActionPatterns.some(pattern => pattern.test(lowerMessage))
  
  // If it's a planning request (not analysis) and not an execution verb, route to PREPARE
  // Exclude analysis keywords from planning intent
  // Include "plan" keyword only if it's a planning action (create/develop plan), not advice (help me plan)
  // Include "campaign" only if it's campaign planning, not campaign content
  if (mode === undefined && (hasPlanningIntent || hasPlanningAction || isPlanningAction || isCampaignPlanning || hasProcessInPlanningContext) && 
      !hasProcessInAnalysisContext && 
      executionVerbs.length === 0) {
    taskType = 'analysis'
    mode = 'PREPARE'
    confidence = 0.95
    reasoning = 'Planning request detected. Routing to PREPARE mode for plan generation.'
  }
  
  // Rule 1: Content/writing/analysis => THINK (only if not already handled by planning)
  if (mode === undefined && hasContentKeywords && executionVerbs.length === 0) {
    taskType = 'content'
    mode = 'THINK'
    confidence = 0.99
    reasoning = 'Content/writing/analysis request detected. Routing to THINK mode for instant output.'
  }
  // Rule 1b: Short/vague THINK prompts (look up, search for, brainstorm, give me advice, etc.) => THINK with high confidence so router uses filter
  const vagueThinkPatterns = [
    /\b(look up|search for|find information|brainstorm|give me advice|what should I do|recommend a strategy)\b/i,
    /\b(help me plan|think through|suggest approaches|research|investigate|explore options)\b/i,
  ]
  if (mode === undefined && vagueThinkPatterns.some(p => p.test(lowerMessage)) && executionVerbs.length === 0) {
    taskType = 'content'
    mode = 'THINK'
    confidence = 0.95
    reasoning = 'Advisory or research request detected. Routing to THINK mode.'
  }
  // Rule 2: Execution verbs but no targets => CLARIFY (priority over content keywords)
  // This handles cases like "send email", "post this" where there's an execution verb but no target
  // Priority: Execution intent takes precedence over content keywords when there's an execution verb
  if (mode === undefined && executionVerbs.length > 0 && namedTargets.length === 0) {
    taskType = 'execution'
    mode = 'CLARIFY'
    confidence = 0.8
    reasoning = `Execution verb "${executionVerbs[0]}" detected but missing target. Requires clarification.`
    requiresClarification = true
    
    const primaryVerb = executionVerbs[0]
    if (primaryVerb === 'send' || primaryVerb === 'message') {
      clarificationQuestion = 'Who should I send this to?'
      missingTargets.push('recipient')
    } else if (primaryVerb === 'post' || primaryVerb === 'publish') {
      clarificationQuestion = 'Where should I post this?'
      missingTargets.push('platform')
    } else if (primaryVerb === 'apply') {
      clarificationQuestion = 'Which job should I apply to?'
      missingTargets.push('jobBoard')
    } else if (primaryVerb === 'book' || primaryVerb === 'schedule') {
      clarificationQuestion = 'What should I schedule and with whom?'
      missingTargets.push('calendar', 'attendees')
    } else {
      clarificationQuestion = `What is the target for "${primaryVerb}"?`
      missingTargets.push('target')
    }
    
    clarificationOptions = [
      { label: 'Just prepare it (PREPARE mode)', value: 'prepare', explanation: 'I\'ll create a plan without executing' },
      { label: 'Execute with target', value: 'execute', explanation: 'I\'ll execute once you provide the target' },
    ]
  }
  // Rule 3: Execution verbs + named targets => EXECUTE (only if not already handled above)
  if (mode === undefined && executionVerbs.length > 0 && namedTargets.length > 0) {
    taskType = 'execution'
    mode = 'EXECUTE'
    confidence = 0.95
    reasoning = `Execution request detected with verb "${executionVerbs[0]}" and target "${namedTargets[0]}". Routing to EXECUTE mode.`
  }
  // Rule 5: Veto keywords check (only if mode not already set and no execution verbs)
  // Veto keywords force THINK mode, but only if execution/planning hasn't already been determined
  if (mode === undefined && executionVerbs.length === 0) {
    const hasVetoKeyword = VETO_KEYWORDS_THINK.some(keyword => {
      const keywordLower = keyword.toLowerCase()
      const regex = new RegExp(`\\b${keywordLower}\\b`, 'i')
      return regex.test(lowerMessage)
    })
    
    if (hasVetoKeyword) {
      taskType = 'content'
      mode = 'THINK'
      confidence = 0.99
      reasoning = `Veto keyword detected. Content/writing request - routing to THINK mode.`
      requiresClarification = false
    }
  }
  
  // Rule 6: Default to THINK for ambiguous requests (only if no execution verbs)
  // If execution verbs are present, they should have been handled by Rule 2 or Rule 3
  if (mode === undefined) {
    // If execution verbs are present but mode is still undefined, something went wrong
    // In this case, prioritize execution intent over content
    if (executionVerbs.length > 0) {
      // Execution verbs present but not handled - default to CLARIFY
      taskType = 'execution'
      mode = 'CLARIFY'
      confidence = 0.7
      reasoning = `Execution verb "${executionVerbs[0]}" detected but routing unclear. Requires clarification.`
      requiresClarification = true
      clarificationQuestion = `What is the target for "${executionVerbs[0]}"?`
      missingTargets.push('target')
      clarificationOptions = [
        { label: 'Just prepare it (PREPARE mode)', value: 'prepare', explanation: 'I\'ll create a plan without executing' },
        { label: 'Execute with target', value: 'execute', explanation: 'I\'ll execute once you provide the target' },
      ]
    } else if (hasContentKeywords) {
      // Content keywords present, no execution verbs - route to THINK
      taskType = 'content'
      mode = 'THINK'
      confidence = 0.9
      reasoning = 'Content request detected. Routing to THINK mode for instant output.'
    } else {
      // Ambiguous - default to THINK
      taskType = 'ambiguous'
      mode = 'THINK'
      confidence = 0.85
      reasoning = 'Ambiguous request. Defaulting to THINK mode for instant helpful output.'
    }
  }
  
  return {
    taskType,
    mode,
    confidence,
    reasoning,
    requiresClarification,
    clarificationQuestion,
    clarificationOptions,
    executionVerbs: executionVerbs.length > 0 ? executionVerbs : undefined,
    namedTargets: namedTargets.length > 0 ? namedTargets : undefined,
    missingTargets: missingTargets.length > 0 ? missingTargets : (requiresClarification ? [] : undefined),
  }
}

/**
 * Validate that THINK mode output never contains execution steps
 */
export function validateThinkOutput(content: string): {
  valid: boolean
  violations: Array<{ verb: string; context: string }>
} {
  const violations: Array<{ verb: string; context: string }> = []
  const lowerContent = content.toLowerCase()
  
  // CRITICAL: Check for execution language (not just verbs in steps)
  // THINK mode must NEVER mention execution, automation, or real-world actions
  // BUT: Exclude generic "execute" (execute the plan) - that's handled in verb check below
  const executionLanguage = [
    'automation', 'automate', 'send', 'post', 'schedule',
    'book', 'create account', 'sign up', 'register', 'upload', 'download',
    'will send', 'will post', 'will schedule', 'going to send', 'going to post',
    'i will send', 'i will post', 'i will schedule', 'i\'ll send', 'i\'ll post',
    'i\'ll schedule', 'i can send', 'i can post', 'i can schedule',
    // Only flag "execution" or "execute" if it's clearly about external execution, not plan execution
    // This is handled more carefully in the verb check below
  ]
  
  for (const phrase of executionLanguage) {
    if (lowerContent.includes(phrase)) {
      // Extract context (sentence containing the phrase)
      const sentences = content.split(/[.!?]\s+/)
      const violatingSentence = sentences.find(s => s.toLowerCase().includes(phrase))
      
      violations.push({
        verb: phrase,
        context: violatingSentence || `Found "${phrase}" in content`,
      })
    }
  }
  
  // Check for "execution" or "execute" but only if it's clearly external execution
  // Generic "execute the plan" is allowed
  if (lowerContent.includes('execution') || lowerContent.includes('execute')) {
    // Check if it's generic plan execution (allowed)
    const isGenericExecution = /\b(execute|execution)\s+(the|this|that|your|my|our|their)?\s*(plan|strategy|process|workflow|approach|method|system|solution|roadmap|timeline|framework|steps|actions?)\b/i.test(content)
    // Check if it's standalone "Execute" in step format (allowed)
    const isStandaloneExecute = /step\s+\d+\s*:\s*execute\s*$/im.test(content) || /\n\s*step\s+\d+\s*:\s*execute\s*$/im.test(content)
    
    // Only flag if it's NOT generic execution
    if (!isGenericExecution && !isStandaloneExecute) {
      // Check if it's clearly external execution language
      const isExternalExecution = /\b(execute|execution)\s+(this|that|it|the\s+(email|message|post|application|meeting|call|tweet|publish|share|invite|upload|download|delete|update|modify))\b/i.test(content)
      if (isExternalExecution) {
        const sentences = content.split(/[.!?]\s+/)
        const violatingSentence = sentences.find(s => s.toLowerCase().includes('execution') || s.toLowerCase().includes('execute'))
        violations.push({
          verb: 'execute',
          context: violatingSentence || `Found execution language in content`,
        })
      }
    }
  }
  
  // Check for execution verbs in content
  for (const verb of EXECUTION_VERBS) {
    const verbLower = verb.toLowerCase()
    if (lowerContent.includes(verbLower)) {
      // CRITICAL: Check for generic "Execute" FIRST (before step pattern checks)
      // "Execute" alone in a step is almost always generic (execute the plan), not external execution
      if (verbLower === 'execute') {
        // Check if it's standalone "Execute" in step format (generic action)
        // Match "Step N: Execute" at end of line (with or without newline before it)
        const isStandaloneExecute = (
          /step\s+\d+\s*:\s*execute\s*$/im.test(content) ||
          /\n\s*step\s+\d+\s*:\s*execute\s*$/im.test(content) ||
          /^\s*\d+\.\s*execute\s*$/im.test(content) ||
          /^\s*[-*•]\s*execute\s*$/im.test(content) ||
          /\n\s*\d+\.\s*execute\s*$/im.test(content) ||
          /\n\s*[-*•]\s*execute\s*$/im.test(content)
        )
        
        // Check if it's "Execute the plan/strategy/etc" (generic action)
        const isExecutePlan = /\bexecute\s+(the|this|that|your|my|our|their)?\s*(plan|strategy|process|workflow|approach|method|system|solution|roadmap|timeline|framework|steps|actions?)\b/i.test(content)
        
        // If it's generic execute, skip this verb entirely
        if (isStandaloneExecute || isExecutePlan) {
          continue // Skip this verb, it's generic
        }
      }
      
      // Check if it's in a step format (e.g., "1. Send email", "Step 2: Post")
      // But exclude common non-execution uses like "ask" (as in "ask for the sale")
      const stepPatterns = [
        // Pattern 1: Verb at start of step (e.g., "1. Send email", "• Post this")
        new RegExp(`(?:^|\\n)\\s*(?:\\d+\\.|step\\s+\\d+|•|[-*])\\s+${verbLower}\\s+`, 'i'),
        // Pattern 2: Verb with target preposition in step (e.g., "1. Send email to client")
        new RegExp(`(?:^|\\n)\\s*(?:\\d+\\.|step\\s+\\d+|•|[-*])\\s+[^\\n]*\\b${verbLower}\\b[^\\n]*(?:to|on|via|with|for)\\s+`, 'i'),
        // Pattern 3: Step with colon format (e.g., "Step 1: Send email", "Step 2: Post on")
        new RegExp(`(?:^|\\n)\\s*(?:step\\s+\\d+[^:]*:)\\s*[^\\n]*\\b${verbLower}\\b`, 'i'),
      ]
      
      const isInStep = stepPatterns.some(pattern => pattern.test(content))
      if (isInStep) {
        // Additional checks: exclude verbs that are part of content descriptions
        // e.g., "Ask for the sale" in a script is content, not execution
        const isContentDescription = new RegExp(`\\b${verbLower}\\s+(for|about|if|whether|what|how|why|when|where)\\s+`, 'i').test(content)
        const isPlanDescription = new RegExp(`(?:step|phase|stage|part)\\s+\\d+[^\\n]*:?[^\\n]*\\b${verbLower}\\b[^\\n]*$`, 'i').test(content)
        
        if (!isContentDescription && !isPlanDescription) {
          // Extract context (sentence or line containing the verb)
          const lines = content.split('\n')
          const violatingLine = lines.find(line => 
            line.toLowerCase().includes(verbLower) && 
            (line.match(/^\s*(?:\d+\.|step|•|[-*])/i) || line.includes(':'))
          )
          
          violations.push({
            verb,
            context: violatingLine || `Found "${verb}" in step format`,
          })
        }
      }
    }
  }
  
  return {
    valid: violations.length === 0,
    violations,
  }
}

/**
 * Extract execution intent from message
 */
export function extractExecutionIntent(message: string): {
  hasExecutionIntent: boolean
  verbs: string[]
  targets: string[]
  isExplicit: boolean
} {
  const filterResult = filterTaskType(message)
  
  return {
    hasExecutionIntent: filterResult.mode === 'EXECUTE' || filterResult.mode === 'CLARIFY',
    verbs: filterResult.executionVerbs || [],
    targets: filterResult.namedTargets || [],
    isExplicit: filterResult.mode === 'EXECUTE' && filterResult.confidence >= 0.95,
  }
}
