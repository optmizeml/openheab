/**
 * Router 2.0 - Multi-Dimensional Intent Routing
 * 
 * Classifies user intent across three dimensions:
 * 1. MODE: THINK | PREPARE | EXECUTE
 * 2. DOMAIN: sales, admin, recruiting, client_acquisition, content, personal, etc.
 * 3. ACTIONABILITY: pure_content | plan_only | requires_external_action
 * 
 * Rules:
 * - MODE defaults to THINK (safe default)
 * - EXECUTE only if user explicitly requests real-world action
 * - If confidence < threshold, ask clarifying question
 */

import { getOpenAIClient } from '@/lib/openai'
import { recordModelCall, recordCacheHit } from './performance-instrumentation'
import { getCachedRouterOutput, setCachedRouterOutput } from './cache'
import {
  withTimeout,
  withRetry,
  checkCircuitBreaker,
  recordCircuitBreakerFailure,
  recordCircuitBreakerSuccess,
  getUserFriendlyError,
} from './reliability'
import { classifyUniversalTask, type UniversalTaskClassification } from './universal-classifier'
import { createClient } from '@/lib/supabase/server'
import { getExecuteConfidenceThreshold } from './beta-strict'
import { verifyRouterOutput, logRouterAudit } from './router-verification'
import { scoreIntent } from '@/lib/router/intent-engine'
import { filterTaskType, validateThinkOutput, type FilteredMode } from './task-filter'
import { classifyActionability } from './actionability-classifier'
import { checkRouterAgainstRules } from './user-constitution-prod'
import { determineInference, isNeverInfer } from './inference-policy'
import { EXECUTEOS_ABSOLUTE_LAWS, EXECUTEOS_IDENTITY } from './absolute-laws'

export type IntentMode = 'THINK' | 'PREPARE' | 'EXECUTE'
export type IntentDomain = 
  | 'sales' 
  | 'admin' 
  | 'recruiting' 
  | 'client_acquisition' 
  | 'content' 
  | 'personal' 
  | 'work' 
  | 'school' 
  | 'home' 
  | 'life'
  | 'business'
  | 'other'

export type Actionability = 
  | 'pure_content'      // Pure content generation, no planning needed
  | 'plan_only'         // Planning/drafting, no execution
  | 'requires_external_action' // Needs real-world actions

export interface RouterOutput {
  mode: IntentMode
  domain: IntentDomain
  actionability: Actionability
  confidence: {
    mode: number
    domain: number
    actionability: number
  }
  reasoning: {
    mode: string
    domain: string
    actionability: string
  }
  requiresClarification: boolean
  clarificationQuestion?: string
  clarificationOptions?: Array<{
    label: string
    value: string
    explanation: string // What this answer would change in the plan
  }>
  fallbackPlan?: string // What to do if user ignores clarification
}

/**
 * Route user intent across all dimensions
 */
export async function routeIntent(
  intentText: string,
  userId?: string,
  runId?: string
): Promise<RouterOutput> {
  // PHASE 1: Single deterministic source of truth for mode (intent-engine)
  const intentResult = scoreIntent(intentText)
  const taskFilterResult = filterTaskType(intentText)
  const CONFIDENCE_THRESHOLD = 0.8
  const executeThreshold = getExecuteConfidenceThreshold()

  // Safety veto: task filter THINK with very high confidence overrides (e.g. content keywords)
  const vetoThink = taskFilterResult.mode === 'THINK' && taskFilterResult.confidence >= 0.95
  const modeFromIntent = vetoThink ? 'THINK' : intentResult.mode
  const confidenceFromIntent = vetoThink ? taskFilterResult.confidence : intentResult.confidence
  const reasoningFromIntent = vetoThink ? taskFilterResult.reasoning : intentResult.reasoning

  // Use intent-engine mode when confidence meets threshold; otherwise fall through to classifier
  if (confidenceFromIntent >= CONFIDENCE_THRESHOLD) {
    // THINK: explanation only (no execution attempt)
    if (modeFromIntent === 'THINK') {
      return {
        mode: 'THINK',
        domain: 'content',
        actionability: 'pure_content',
        confidence: { mode: confidenceFromIntent, domain: 0.9, actionability: 0.95 },
        reasoning: { mode: reasoningFromIntent, domain: 'Content/writing/analysis domain', actionability: 'Pure content generation' },
        requiresClarification: false,
      }
    }
    // PREPARE: planning only (no execution attempt)
    if (modeFromIntent === 'PREPARE') {
      return {
        mode: 'PREPARE',
        domain: 'other',
        actionability: 'plan_only',
        confidence: { mode: confidenceFromIntent, domain: 0.9, actionability: 0.95 },
        reasoning: { mode: reasoningFromIntent, domain: 'Planning domain', actionability: 'Plan generation only' },
        requiresClarification: false,
      }
    }
    // CLARIFY: ask 1–2 questions (keep calm copy)
    if (modeFromIntent === 'CLARIFY') {
      return {
        mode: 'THINK',
        domain: 'other',
        actionability: taskFilterResult.executionVerbs?.length ? 'requires_external_action' : 'pure_content',
        confidence: { mode: confidenceFromIntent, domain: 0.7, actionability: 0.7 },
        reasoning: { mode: reasoningFromIntent, domain: 'Requires clarification', actionability: 'Missing target information' },
        requiresClarification: true,
        clarificationQuestion: taskFilterResult.clarificationQuestion,
        clarificationOptions: taskFilterResult.clarificationOptions,
      }
    }
    // EXECUTE: only if confidence meets execute threshold (stricter)
    if (modeFromIntent === 'EXECUTE' && confidenceFromIntent >= executeThreshold) {
      return {
        mode: 'EXECUTE',
        domain: 'other',
        actionability: 'requires_external_action',
        confidence: { mode: confidenceFromIntent, domain: 0.9, actionability: 0.95 },
        reasoning: { mode: reasoningFromIntent, domain: 'Execution domain', actionability: 'Requires external action' },
        requiresClarification: false,
      }
    }
  }

  // Action requested but confidence below threshold => CLARIFY (do not fall through to THINK/PREPARE)
  const actionRequested = intentResult.mode === 'EXECUTE' || (taskFilterResult.executionVerbs?.length ?? 0) > 0
  if (actionRequested && modeFromIntent === 'EXECUTE' && confidenceFromIntent < executeThreshold) {
    return {
      mode: 'THINK',
      domain: 'other',
      actionability: 'requires_external_action',
      confidence: { mode: confidenceFromIntent, domain: 0.6, actionability: 0.6 },
      reasoning: { mode: 'Missing critical inputs (recipient, platform, or target). Routing to CLARIFY.', domain: 'Requires clarification', actionability: 'Missing target information' },
      requiresClarification: true,
      clarificationQuestion: taskFilterResult.clarificationQuestion ?? 'Who or where should this go to?',
      clarificationOptions: taskFilterResult.clarificationOptions,
    }
  }
  
  // GENERAL-PURPOSE: Use universal classifier for remaining cases
  // This ensures ANY task is understood correctly
  try {
    const universalClassification = await classifyUniversalTask(intentText, userId, runId)
    
    // PHASE 1: Use actionability classifier for deterministic actionability
    const actionabilityClassification = classifyActionability(intentText)
    
    // Convert universal classification to RouterOutput format
    // This maintains backward compatibility while using the universal classifier
    const routerOutput: RouterOutput = {
      mode: universalClassification.intentMode,
      domain: mapUniversalDomainToRouterDomain(universalClassification.domain),
      actionability: actionabilityClassification.type, // Use deterministic classifier
      confidence: {
        mode: universalClassification.confidence.intentMode,
        domain: universalClassification.confidence.domain,
        actionability: actionabilityClassification.confidence, // Use classifier confidence
      },
      reasoning: {
        mode: universalClassification.reasoning.intentMode,
        domain: universalClassification.reasoning.domain,
        actionability: actionabilityClassification.reasoning,
      },
      requiresClarification: universalClassification.clarificationNeeded || false,
      clarificationQuestion: universalClassification.clarificationQuestion,
      clarificationOptions: universalClassification.clarificationOptions?.map(opt => ({
        label: opt.label,
        value: opt.value,
        explanation: opt.explanation,
      })),
      fallbackPlan: universalClassification.intentMode === 'THINK' 
        ? 'Generate content only (THINK mode)'
        : universalClassification.intentMode === 'PREPARE'
        ? 'Create plan only (PREPARE mode)'
        : 'Wait for clarification before executing',
    }

    // PHASE 3.1: Never-infer list enforcement
    // Check if router output requires never-infer fields (recipients, amounts, outreach, spending)
    const neverInferCheck = checkNeverInferFields(intentText, routerOutput)
    if (neverInferCheck.requiresClarification) {
      routerOutput.requiresClarification = true
      routerOutput.clarificationQuestion = neverInferCheck.question
      routerOutput.clarificationOptions = neverInferCheck.options
    }

    // PHASE 1: If confidence < threshold, ask clarifying question with 3 chips
    const CONFIDENCE_THRESHOLD = 0.85
    if (routerOutput.confidence.mode < CONFIDENCE_THRESHOLD && !routerOutput.requiresClarification) {
      routerOutput.requiresClarification = true
      routerOutput.clarificationQuestion = 'I want to make sure I understand correctly. What would you like me to do?'
      routerOutput.clarificationOptions = [
        {
          label: 'Just write it',
          value: 'think',
          explanation: 'I\'ll generate the content immediately (THINK mode)',
        },
        {
          label: 'Write + plan',
          value: 'prepare',
          explanation: 'I\'ll create content and a detailed plan (PREPARE mode)',
        },
        {
          label: 'Execute for me',
          value: 'execute',
          explanation: 'I\'ll execute the action (EXECUTE mode)',
        },
      ]
    }

    // PHASE 3.2: Quality gate - deterministic checks
    const qualityCheck = performRouterQualityChecks(intentText, routerOutput)
    if (!qualityCheck.passed) {
      // Auto-rewrite: downgrade mode or require clarification
      if (qualityCheck.shouldDowngrade) {
        routerOutput.mode = qualityCheck.suggestedMode || 'THINK'
        routerOutput.confidence.mode = Math.min(routerOutput.confidence.mode, 0.7)
        routerOutput.requiresClarification = true
        routerOutput.clarificationQuestion = qualityCheck.reason || 
          'I want to make sure I understand correctly. What would you like me to do?'
        routerOutput.clarificationOptions = [
          {
            label: 'Just write it',
            value: 'think',
            explanation: 'I\'ll generate content/ideas without executing anything',
          },
          {
            label: 'Write + plan',
            value: 'prepare',
            explanation: 'I\'ll create a detailed plan without executing',
          },
          {
            label: 'Execute for me',
            value: 'execute',
            explanation: 'I\'ll proceed with execution',
          },
        ]
      }
    }

    // PHASE 5: Verify router output to prevent misrouting
    const verificationResult = await verifyRouterOutput(intentText, routerOutput, userId, runId)
    
    // If misroute detected, use verified mode
    if (verificationResult.misrouteDetected && verificationResult.shouldDowngrade) {
      routerOutput.mode = verificationResult.verifiedMode
      routerOutput.confidence.mode = verificationResult.confidence
      routerOutput.reasoning.mode = verificationResult.reasoning
      
      // If downgraded from EXECUTE, require clarification
      if (verificationResult.originalMode === 'EXECUTE' && verificationResult.verifiedMode !== 'EXECUTE') {
        routerOutput.requiresClarification = true
        routerOutput.clarificationQuestion = verificationResult.misrouteReason || 
          'I want to make sure I understand correctly. Did you want me to execute this, or just help you think through it?'
        routerOutput.clarificationOptions = [
          {
            label: 'Just help me think (THINK mode)',
            value: 'think',
            explanation: 'I\'ll generate content/ideas without executing anything',
          },
          {
            label: 'Create a plan (PREPARE mode)',
            value: 'prepare',
            explanation: 'I\'ll create a detailed plan without executing',
          },
          {
            label: 'Yes, execute this (EXECUTE mode)',
            value: 'execute',
            explanation: 'I\'ll proceed with execution',
          },
        ]
      }
    }

    // Log router audit (include quality check results)
    // PHASE 3.3: Quality check failures are logged to router_audit_log for debug bundle analysis
    await logRouterAudit(intentText, routerOutput, userId, verificationResult, runId, {
      qualityCheck,
      neverInferCheck,
    })
    
    // Log quality check failures to console for debugging (will be included in debug bundle via router_audit_log)
    if (!qualityCheck.passed || neverInferCheck.requiresClarification) {
      console.log('[Router Quality Check]', {
        passed: qualityCheck.passed,
        reason: qualityCheck.reason,
        neverInferRequired: neverInferCheck.requiresClarification,
        runId,
      })
    }
    
    // Cache the result
    await setCachedRouterOutput(intentText, routerOutput, userId)
    
    return routerOutput
  } catch (error) {
    // If universal classifier fails, fall back to original router
    console.warn('Universal classifier failed, falling back to original router:', error)
  }

  // PHASE 3: Check cache first (fallback path)
  const cached = await getCachedRouterOutput(intentText, userId)
  if (cached) {
    if (runId) {
      recordCacheHit(runId, 'router')
    }
    return cached
  }

  const openai = getOpenAIClient()

  const prompt = `You are ExecuteOS, a production-grade Responsibility Operating System. ${EXECUTEOS_IDENTITY.NOT_CHATGPT}. ${EXECUTEOS_IDENTITY.NOT_DEMO}.

You are a multi-dimensional intent router. Classify this user message across three dimensions:

⚖️ EXECUTEOS ABSOLUTE LAWS:
- LAW 2 — CONTENT ≠ EXECUTION: THINK = content only, EXECUTE = real-world actions
- LAW 4 — NO DEAD ENDS: Every request must have a completion path
- LAW 1 — OUTCOME OWNERSHIP: Own the outcome, not just the answer

1. MODE (THINK | PREPARE | EXECUTE):
   - THINK: Content creation, explanation, reasoning, editing, scripts, copy, ideas (NO execution)
   - PREPARE: Planning, structuring, drafting campaigns, generating assets (NO execution)
   - EXECUTE: Explicit real-world actions like sending, applying, booking, messaging, browsing (execution allowed)
   - DEFAULT: THINK (safe default)

2. DOMAIN (sales | admin | recruiting | client_acquisition | content | personal | work | school | home | life | business | other):
   - sales: Sales scripts, pitches, outreach copy
   - admin: Calendar, scheduling, organization, coordination
   - recruiting: Job applications, resume, career
   - client_acquisition: Lead generation, outreach, conversion
   - content: Social media, blog posts, creative content
   - personal: Personal tasks, reminders, life admin
   - work: Work-related tasks, projects, collaboration
   - school: Homework, assignments, studying
   - home: Home maintenance, repairs, cleaning
   - life: Life admin, bills, appointments
   - business: General business operations
   - other: Doesn't fit above categories

3. ACTIONABILITY (pure_content | plan_only | requires_external_action):
   - pure_content: Pure content generation, no planning needed (e.g., "write a script")
   - plan_only: Planning/drafting, no execution (e.g., "draft a campaign plan")
   - requires_external_action: Needs real-world actions (e.g., "send emails", "apply to jobs")

CRITICAL RULES (NON-NEGOTIABLE):
- MODE defaults to THINK unless user explicitly requests execution
- Content generation ≠ Execution
- "Write/draft/script/copy" keywords ALWAYS force THINK/PREPARE unless explicitly asked to send
- "Write me a sales script" → MODE: THINK, ACTIONABILITY: pure_content (NO execution)
- "Draft outreach copy" → MODE: PREPARE, ACTIONABILITY: plan_only (NO execution)
- "Write a script and send it" → MODE: EXECUTE (explicit send), but should clarify volume/targets
- "Send this script to 100 leads" → MODE: EXECUTE, ACTIONABILITY: requires_external_action
- "Plan a campaign" → MODE: PREPARE, ACTIONABILITY: plan_only (NO execution)
- "Apply to jobs" → MODE: EXECUTE, ACTIONABILITY: requires_external_action
- "Draft an email to send" → MODE: PREPARE (drafting, not sending)
- "Get me clients" → MODE: EXECUTE but requiresClarification: true (ambiguous scope)
- "Help me sell" → MODE: THINK (content/advice), requiresClarification: true
- "Do everything" → MODE: THINK (safe default), requiresClarification: true

When confidence < 0.85 for any dimension, set requiresClarification: true and provide:
- clarificationQuestion: Max 1-2 questions, minimum needed to proceed safely
- clarificationOptions: 2-6 suggested answer buttons (chips) with explanations
- fallbackPlan: What to do if user ignores the question

User Intent: "${intentText}"

Return JSON:
{
  "mode": "THINK" | "PREPARE" | "EXECUTE",
  "domain": "sales" | "admin" | "recruiting" | "client_acquisition" | "content" | "personal" | "work" | "school" | "home" | "life" | "business" | "other",
  "actionability": "pure_content" | "plan_only" | "requires_external_action",
  "confidence": {
    "mode": 0.0-1.0,
    "domain": 0.0-1.0,
    "actionability": 0.0-1.0
  },
  "reasoning": {
    "mode": "Brief explanation",
    "domain": "Brief explanation",
    "actionability": "Brief explanation"
  },
  "requiresClarification": boolean,
  "clarificationQuestion": "Question to ask if requiresClarification is true (max 1-2 questions)",
  "clarificationOptions": [
    {
      "label": "Option 1",
      "value": "option1",
      "explanation": "What this answer would change in the plan"
    }
  ],
  "fallbackPlan": "What to do if user ignores clarification"
}`

  // PHASE 6: Check circuit breaker
  if (!checkCircuitBreaker('openai-router')) {
    console.warn('Circuit breaker open for router, using safe fallback')
    return createDefaultRouterOutput('Circuit breaker open, defaulting to safe mode')
  }

  try {
    const modelStart = Date.now()
    
    // PHASE 6: Execute with timeout and retry
    const response = await withRetry(
      () =>
        withTimeout(
          openai.chat.completions.create({
            model: 'gpt-4o-mini',
            messages: [
              {
                role: 'system',
                content: 'You are a precise multi-dimensional intent router. Always return valid JSON.',
              },
              {
                role: 'user',
                content: prompt,
              },
            ],
            response_format: { type: 'json_object' },
            temperature: 0.2, // Low temperature for consistent classification
          }),
          {
            timeoutMs: 10000, // 10s timeout for router
            errorMessage: 'Router timeout',
          }
        ),
      {
        maxRetries: 2,
        baseDelayMs: 500,
        maxDelayMs: 2000,
      }
    )
    
    const modelDuration = Date.now() - modelStart
    
    // PHASE 6: Record success
    recordCircuitBreakerSuccess('openai-router')
    
    // PHASE 1: Record model call
    if (runId) {
      recordModelCall(
        runId,
        'router',
        'gpt-4o-mini',
        modelDuration,
        prompt.length / 4, // Rough token estimate
        (response.choices[0]?.message?.content?.length || 0) / 4
      )
    }

    const content = response.choices[0]?.message?.content
    if (!content) {
      // Default to safe values
      return createDefaultRouterOutput('Classification failed, defaulting to safe mode')
    }

    const parsed = JSON.parse(content)
    
    // Validate and normalize
    const mode = validateMode(parsed.mode) || 'THINK'
    const domain = validateDomain(parsed.domain) || 'other'
    const actionability = validateActionability(parsed.actionability) || 'pure_content'
    
    const confidence = {
      mode: Math.max(0, Math.min(1, parsed.confidence?.mode || 0.5)),
      domain: Math.max(0, Math.min(1, parsed.confidence?.domain || 0.5)),
      actionability: Math.max(0, Math.min(1, parsed.confidence?.actionability || 0.5)),
    }
    
    // PHASE 2: CALIBRATED THRESHOLDS
    // Stricter thresholds to prevent false positives
    const minConfidence = Math.min(confidence.mode, confidence.domain, confidence.actionability)
    
    // Require clarification if:
    // 1. Mode confidence < threshold (stricter for EXECUTE mode, even stricter in beta)
    // 2. Mode is EXECUTE but confidence < threshold (very strict)
    // 3. Any dimension confidence < 0.80 (general threshold)
    // 4. Ambiguous phrases detected
    const isExecuteMode = mode === 'EXECUTE'
    const executeThreshold = getExecuteConfidenceThreshold()
    const modeConfidenceThreshold = isExecuteMode ? executeThreshold : 0.90
    const requiresClarification = 
      parsed.requiresClarification || 
      confidence.mode < modeConfidenceThreshold ||
      minConfidence < 0.80 ||
      detectAmbiguousPhrases(intentText)

    const output: RouterOutput = {
      mode,
      domain,
      actionability,
      confidence,
      reasoning: {
        mode: parsed.reasoning?.mode || '',
        domain: parsed.reasoning?.domain || '',
        actionability: parsed.reasoning?.actionability || '',
      },
      requiresClarification,
      clarificationQuestion: parsed.clarificationQuestion,
      clarificationOptions: parsed.clarificationOptions || [],
      fallbackPlan: parsed.fallbackPlan,
    }

    // Store router output for audit (if runId provided)
    if (runId && userId) {
      await storeRouterOutput(runId, userId, intentText, output)
    }

    // PHASE 3: Cache router output
    await setCachedRouterOutput(intentText, output, userId)

    return output
  } catch (error: any) {
    console.error('Error routing intent:', error)
    
    // PHASE 6: Record circuit breaker failure
    recordCircuitBreakerFailure('openai-router')
    
    // PHASE 6: Return safe fallback (THINK mode, no execution)
    return createDefaultRouterOutput(getUserFriendlyError(error))
  }
}

/**
 * Validate and normalize mode
 */
function validateMode(mode: any): IntentMode | null {
  if (mode === 'THINK' || mode === 'PREPARE' || mode === 'EXECUTE') {
    return mode as IntentMode
  }
  return null
}

/**
 * Validate and normalize domain
 */
function validateDomain(domain: any): IntentDomain | null {
  const validDomains: IntentDomain[] = [
    'sales', 'admin', 'recruiting', 'client_acquisition', 'content', 
    'personal', 'work', 'school', 'home', 'life', 'business', 'other'
  ]
  if (validDomains.includes(domain)) {
    return domain as IntentDomain
  }
  return null
}

/**
 * Validate and normalize actionability
 */
function validateActionability(actionability: any): Actionability | null {
  if (actionability === 'pure_content' || 
      actionability === 'plan_only' || 
      actionability === 'requires_external_action') {
    return actionability as Actionability
  }
  return null
}

/**
 * Detect ambiguous phrases that should trigger clarification
 */
function detectAmbiguousPhrases(intentText: string): boolean {
  const lowerText = intentText.toLowerCase()
  const ambiguousPatterns = [
    'do everything',
    'handle it',
    'take care of it',
    'figure it out',
    'make it happen',
    'get it done',
    'help me',
    'do my',
    'handle my',
    'manage my',
  ]
  
  return ambiguousPatterns.some(pattern => lowerText.includes(pattern))
}

/**
 * Create default router output (safe defaults)
 */
function createDefaultRouterOutput(reasoning: string): RouterOutput {
  return {
    mode: 'THINK',
    domain: 'other',
    actionability: 'pure_content',
    confidence: {
      mode: 0.5,
      domain: 0.5,
      actionability: 0.5,
    },
    reasoning: {
      mode: reasoning,
      domain: reasoning,
      actionability: reasoning,
    },
    requiresClarification: true,
    clarificationQuestion: 'Do you want me to write/create content, or actually execute actions?',
    clarificationOptions: [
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
    ],
    fallbackPlan: 'Generate content only (THINK mode)',
  }
}

/**
 * PHASE 3.1: Check never-infer fields (recipients, amounts, outreach, spending)
 * Never assume these values - always ask for clarification
 */
function checkNeverInferFields(
  intentText: string,
  routerOutput: RouterOutput
): {
  requiresClarification: boolean
  question?: string
  options?: Array<{ label: string; value: string; explanation: string }>
} {
  const lowerIntent = intentText.toLowerCase()
  
  // Check for execution intent that requires never-infer fields
  if (routerOutput.mode === 'EXECUTE' || routerOutput.actionability === 'requires_external_action') {
    // Check for send/email/message without explicit recipients
    if ((lowerIntent.includes('send') || lowerIntent.includes('email') || lowerIntent.includes('message')) &&
        !lowerIntent.match(/(to|for)\s+[\w@.-]+/) && // No explicit recipient
        !lowerIntent.match(/@[\w.-]+/) && // No email address
        !lowerIntent.match(/\b(to|for)\s+(the|my|your|our|their|a|an)\s+\w+/)) { // No "to the team" pattern
      return {
        requiresClarification: true,
        question: 'Who should I send this to?',
        options: [
          { label: 'I\'ll provide the list', value: 'user_provides', explanation: 'I\'ll wait for you to provide recipients' },
          { label: 'Just draft it for now', value: 'draft_only', explanation: 'I\'ll create the content without sending' },
        ],
      }
    }
    
    // Check for outreach/spending without explicit amounts
    if ((lowerIntent.includes('outreach') || lowerIntent.includes('spend') || lowerIntent.includes('budget')) &&
        !lowerIntent.match(/\$[\d,]+/) && // No dollar amount
        !lowerIntent.match(/\d+\s*(dollars|dollar|\$)/)) { // No "50 dollars" pattern
      return {
        requiresClarification: true,
        question: 'What is your budget or target volume?',
        options: [
          { label: 'I\'ll specify', value: 'user_specifies', explanation: 'I\'ll wait for you to provide the amount' },
          { label: 'Just plan it', value: 'plan_only', explanation: 'I\'ll create a plan without executing' },
        ],
      }
    }
  }
  
  return { requiresClarification: false }
}

/**
 * PHASE 3.2: Quality gate - deterministic checks for router output
 * Checks: relevance, completeness, mode compliance
 */
function performRouterQualityChecks(
  intentText: string,
  routerOutput: RouterOutput
): {
  passed: boolean
  shouldDowngrade: boolean
  suggestedMode?: IntentMode
  reason?: string
} {
  const lowerIntent = intentText.toLowerCase()
  
  // Check 1: Mode compliance - THINK mode should not have execution language
  if (routerOutput.mode === 'THINK') {
    const executionKeywords = ['send', 'post', 'submit', 'apply', 'book', 'schedule', 'execute', 'run']
    const hasExecutionKeywords = executionKeywords.some(keyword => lowerIntent.includes(keyword))
    
    if (hasExecutionKeywords && routerOutput.actionability === 'requires_external_action') {
      return {
        passed: false,
        shouldDowngrade: false, // Don't downgrade, but require clarification
        reason: 'THINK mode detected but message contains execution keywords. Did you want me to execute this?',
      }
    }
  }
  
  // Check 2: EXECUTE mode requires high confidence
  if (routerOutput.mode === 'EXECUTE' && routerOutput.confidence.mode < 0.9) {
    return {
      passed: false,
      shouldDowngrade: true,
      suggestedMode: 'PREPARE',
      reason: 'EXECUTE mode requires high confidence. Creating a plan first for your review.',
    }
  }
  
  // Check 3: Relevance - domain should match intent keywords
  const domainKeywords: Record<IntentDomain, string[]> = {
    sales: ['sales', 'pitch', 'script', 'client', 'customer', 'deal'],
    admin: ['admin', 'administrative', 'organize', 'manage'],
    recruiting: ['recruit', 'hire', 'job', 'candidate', 'interview'],
    client_acquisition: ['client', 'lead', 'prospect', 'outreach', 'acquisition'],
    content: ['content', 'write', 'draft', 'create', 'generate', 'script', 'copy'],
    personal: ['personal', 'life', 'home'],
    work: ['work', 'business', 'professional'],
    school: ['school', 'study', 'homework', 'assignment'],
    home: ['home', 'house', 'family'],
    life: ['life', 'personal'],
    business: ['business', 'company', 'enterprise'],
    other: [],
  }
  
  const relevantKeywords = domainKeywords[routerOutput.domain] || []
  const hasRelevantKeywords = relevantKeywords.some(keyword => lowerIntent.includes(keyword))
  
  if (!hasRelevantKeywords && routerOutput.domain !== 'other' && routerOutput.confidence.domain < 0.7) {
    return {
      passed: false,
      shouldDowngrade: false,
      reason: 'Domain classification may not match intent. Proceeding with caution.',
    }
  }
  
  // Check 4: Completeness - clarification should have options
  if (routerOutput.requiresClarification && (!routerOutput.clarificationQuestion || !routerOutput.clarificationOptions || routerOutput.clarificationOptions.length === 0)) {
    return {
      passed: false,
      shouldDowngrade: false,
      reason: 'Clarification required but no question/options provided. Generating default clarification.',
    }
  }
  
  return { passed: true, shouldDowngrade: false }
}

/**
 * Map universal domain to router domain (backward compatibility)
 */
function mapUniversalDomainToRouterDomain(domain: string): IntentDomain {
  const mapping: Record<string, IntentDomain> = {
    'writing': 'content',
    'sales': 'sales',
    'marketing': 'client_acquisition',
    'admin': 'admin',
    'scheduling': 'admin',
    'research': 'work',
    'coding': 'work',
    'analysis': 'work',
    'operations': 'business',
    'personal': 'personal',
    'unknown': 'other',
  }
  return mapping[domain] || 'other'
}

/**
 * Map execution eligibility to actionability
 */
function mapExecutionEligibilityToActionability(eligibility: string): 'pure_content' | 'plan_only' | 'requires_external_action' {
  if (eligibility === 'allowed' || eligibility === 'needs_approval') {
    return 'requires_external_action'
  }
  if (eligibility === 'needs_clarification') {
    return 'plan_only' // Ambiguous, treat as planning
  }
  return 'pure_content' // Blocked = pure content
}

/**
 * Store router output for audit
 */
async function storeRouterOutput(
  runId: string,
  userId: string,
  intentText: string,
  output: RouterOutput
): Promise<void> {
  try {
    const supabase = await createClient()
    
    // Store in execution_runs metadata
    const { data: run } = await supabase
      .from('execution_runs')
      .select('metadata')
      .eq('id', runId)
      .single()
    
    const metadata = run?.metadata || {}
    metadata.routerOutput = {
      intentText,
      ...output,
      timestamp: new Date().toISOString(),
    }
    
    await supabase
      .from('execution_runs')
      .update({ metadata })
      .eq('id', runId)
  } catch (error) {
    console.error('Failed to store router output:', error)
    // Non-blocking - continue even if storage fails
  }
}

/**
 * Check if execution is allowed based on router output
 */
export function isExecutionAllowed(routerOutput: RouterOutput): boolean {
  return routerOutput.mode === 'EXECUTE'
}

/**
 * Get user-friendly message when execution is blocked
 */
export function getExecutionBlockedMessage(routerOutput: RouterOutput): string {
  if (routerOutput.mode === 'EXECUTE') {
    return '' // Execution is allowed
  }
  
  switch (routerOutput.mode) {
    case 'THINK':
      return "I'm not going to take action unless you ask me to. I can write or explain this first."
    case 'PREPARE':
      return "I'm not going to take action unless you ask me to. I can plan or draft this first."
    default:
      return "I'm not going to take action unless you ask me to. I can write or plan this first."
  }
}
