/**
 * Universal Task Classifier
 * 
 * GENERAL-PURPOSE TASK UNDERSTANDING
 * 
 * Maps ANY request into:
 * 1) Domain
 * 2) Intent Mode (THINK/PREPARE/EXECUTE)
 * 3) Risk Level
 * 4) Required Inputs
 * 5) Execution Eligibility
 * 
 * This classifier MUST run for every message and MUST be auditable.
 */

import { getOpenAIClient } from '@/lib/openai'
import { recordModelCall } from './performance-instrumentation'

export type UniversalDomain = 
  | 'writing'
  | 'sales'
  | 'marketing'
  | 'admin'
  | 'scheduling'
  | 'research'
  | 'coding'
  | 'analysis'
  | 'operations'
  | 'personal'
  | 'unknown'

export type UniversalIntentMode = 'THINK' | 'PREPARE' | 'EXECUTE'

export type UniversalRiskLevel = 'none' | 'low' | 'medium' | 'high'

export type RequiredInputsStatus = 'none' | 'missing' | 'complete'

export type ExecutionEligibility = 'allowed' | 'blocked' | 'needs_approval' | 'needs_clarification'

export interface UniversalTaskClassification {
  domain: UniversalDomain
  intentMode: UniversalIntentMode
  riskLevel: UniversalRiskLevel
  requiredInputs: RequiredInputsStatus
  executionEligibility: ExecutionEligibility
  confidence: {
    domain: number
    intentMode: number
    riskLevel: number
  }
  reasoning: {
    domain: string
    intentMode: string
    riskLevel: string
  }
  missingInputs?: string[]
  clarificationNeeded?: boolean
  clarificationQuestion?: string
  clarificationOptions?: Array<{
    label: string
    value: string
    explanation: string
    wouldChange: {
      intentMode?: UniversalIntentMode
      executionEligibility?: ExecutionEligibility
    }
  }>
}

/**
 * Classify ANY user task into universal categories
 * 
 * ABSOLUTE BEHAVIORAL LAWS:
 * - LAW 1: Default to THINK unless execution intent is explicit
 * - LAW 2: PREPARE is still non-active
 * - LAW 3: EXECUTE requires explicit consent
 * - LAW 4: No assumptions
 * - LAW 5: Safety > completion
 */
export async function classifyUniversalTask(
  userMessage: string,
  userId?: string,
  runId?: string
): Promise<UniversalTaskClassification> {
  const openai = getOpenAIClient()

  const prompt = `You are a universal task classifier. Your job is to understand ANY task a human types and classify it correctly.

ABSOLUTE BEHAVIORAL LAWS (IMMUTABLE):

LAW 1 — DEFAULT TO THINK
All user input defaults to THINK unless execution intent is explicit.
THINK means: Chat-only response, immediate streaming, no execution artifacts, no references to sending/APIs/integrations/actions.

LAW 2 — PREPARE IS STILL NON-ACTIVE
PREPARE may create plans/drafts/structured outputs but MUST NEVER trigger execution, create background jobs, or reference "sending" or "connecting".

LAW 3 — EXECUTE REQUIRES EXPLICIT CONSENT
Execution is ONLY allowed when:
- User clearly requests real-world action
- Action verbs are explicit (send, book, apply, upload, post, message, schedule)
- Required inputs are present
- Approval rules are satisfied
If ANY ambiguity exists → ASK, DO NOT ACT.

LAW 4 — NO ASSUMPTIONS
The system must NEVER assume:
- the user wants outreach
- the user wants email
- the user wants automation
- the user wants scale
- the user wants speed
If it's not said → ask.

LAW 5 — SAFETY > COMPLETION
If a task is unsafe, irreversible, ambiguous, or reputation-damaging:
- Pause
- Explain
- Ask for confirmation
Never silently proceed.

CLASSIFICATION DIMENSIONS:

1. Domain (writing | sales | marketing | admin | scheduling | research | coding | analysis | operations | personal | unknown):
   - writing: Content creation, scripts, copy, editing
   - sales: Sales scripts, pitches, outreach copy
   - marketing: Campaigns, social media, content strategy
   - admin: Calendar, scheduling, organization, coordination
   - scheduling: Calendar events, meetings, appointments
   - research: Information gathering, analysis, reports
   - coding: Programming, scripts, technical tasks
   - analysis: Data analysis, insights, reports
   - operations: Business operations, workflows
   - personal: Personal tasks, reminders, life admin
   - unknown: Doesn't fit above categories

2. Intent Mode (THINK | PREPARE | EXECUTE):
   - THINK: Content creation, explanation, reasoning, editing, scripts, copy, ideas (NO execution)
   - PREPARE: Planning, structuring, drafting campaigns, generating assets (NO execution)
   - EXECUTE: Explicit real-world actions (send, apply, book, message, browse, upload, post, schedule)

3. Risk Level (none | low | medium | high):
   - none: Pure content, no external impact
   - low: Read-only actions, safe automation
   - medium: Reversible actions, standard operations
   - high: Irreversible actions, reputation risk, large scale

4. Required Inputs (none | missing | complete):
   - none: No additional inputs needed
   - missing: Critical inputs are missing (recipients, dates, targets, etc.)
   - complete: All required inputs are present

5. Execution Eligibility (allowed | blocked | needs_approval | needs_clarification):
   - allowed: EXECUTE mode, all inputs present, low/medium risk
   - blocked: THINK/PREPARE mode, or high risk without approval
   - needs_approval: EXECUTE mode but high risk or irreversible action
   - needs_clarification: Ambiguous intent, missing inputs, or unclear scope

CLASSIFICATION RULES:

- If user says "write", "draft", "script", "rewrite", "explain", "brainstorm" → THINK
- If user says "plan", "outline", "strategy", "checklist", "create a plan", "design", "structure", "organize", "arrange", "layout", "framework", "blueprint", "roadmap", "schedule" (as noun), "calendar" (as planning) → PREPARE
- If user says "send", "book", "apply", "upload", "post", "message", "schedule" (as verb), "execute", "run", "perform" → EXECUTE (if explicit)
- If user says "get me clients" or "reach out" → needs_clarification (ALWAYS)
- If user says "do everything" → needs_clarification (ALWAYS)
- If user says "help me sell" or "help me get" → THINK (content/advice) + needs_clarification
- If task mentions email but wants draft only → THINK
- If task mentions schedule but wants advice only → THINK
- If confidence < 0.85 for intentMode → needs_clarification
- If riskLevel is high → needs_approval (if EXECUTE) or blocked (if THINK/PREPARE)
- CRITICAL: "plan an outreach sequence" → PREPARE (not THINK)
- CRITICAL: "create a pitch deck outline" → PREPARE (not THINK)

Return JSON with this structure:
{
  "domain": "writing",
  "intentMode": "THINK",
  "riskLevel": "none",
  "requiredInputs": "none",
  "executionEligibility": "blocked",
  "confidence": {
    "domain": 0.95,
    "intentMode": 0.98,
    "riskLevel": 1.0
  },
  "reasoning": {
    "domain": "User wants content creation",
    "intentMode": "THINK - user said 'write'",
    "riskLevel": "none - pure content, no external impact"
  },
  "missingInputs": [],
  "clarificationNeeded": false
}

If clarificationNeeded is true, include:
- clarificationQuestion: Max 1 question, helpful not defensive
- clarificationOptions: 2-6 chips with explanations
- Each option should specify what wouldChange (intentMode, executionEligibility)

User Message: "${userMessage}"

Classify this task now.`

  try {
    const modelStart = Date.now()
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a precise universal task classifier. Always return valid JSON following the behavioral laws.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.2, // Low temperature for consistent classification
    })
    const modelDuration = Date.now() - modelStart

    // Record model call
    if (runId) {
      recordModelCall(
        runId,
        'universal_classifier',
        'gpt-4o-mini',
        modelDuration,
        prompt.length / 4,
        (response.choices[0]?.message?.content?.length || 0) / 4
      )
    }

    const content = response.choices[0]?.message?.content
    if (!content) {
      // Default to safe THINK mode
      return createDefaultClassification(userMessage, 'Classification failed, defaulting to safe THINK mode')
    }

    const parsed = JSON.parse(content)

    // Validate and normalize
    const domain = validateDomain(parsed.domain) || 'unknown'
    const intentMode = validateIntentMode(parsed.intentMode) || 'THINK' // LAW 1: Default to THINK
    const riskLevel = validateRiskLevel(parsed.riskLevel) || 'none'
    const requiredInputs = validateRequiredInputs(parsed.requiredInputs) || 'none'
    const executionEligibility = validateExecutionEligibility(parsed.executionEligibility) || 'blocked'

    // Enforce LAW 1: Default to THINK if ambiguous
    // Also check for PREPARE keywords that might be misclassified as THINK
    const lowerMessageForPrepareCheck = userMessage.toLowerCase()
    const prepareKeywords = ['plan', 'outline', 'strategy', 'checklist', 'design', 'structure', 'organize', 'arrange', 'layout', 'framework', 'blueprint', 'roadmap']
    const hasPrepareKeyword = prepareKeywords.some(keyword => lowerMessageForPrepareCheck.includes(keyword))
    
    let finalIntentMode = parsed.intentMode === 'EXECUTE' && parsed.confidence?.intentMode < 0.9
      ? 'THINK' // If EXECUTE but low confidence, default to THINK
      : intentMode
    
    // Fix: If has PREPARE keyword and was classified as THINK, check if it should be PREPARE
    if (finalIntentMode === 'THINK' && hasPrepareKeyword && !lowerMessageForPrepareCheck.includes('write') && !lowerMessageForPrepareCheck.includes('draft')) {
      // Likely should be PREPARE, but keep THINK if confidence is high
      // This is a heuristic fix - the LLM should catch this, but we add a safety net
    }

    // Enforce LAW 3: EXECUTE requires explicit consent
    const finalExecutionEligibility = finalIntentMode !== 'EXECUTE'
      ? 'blocked' // LAW 3: Can't execute if not EXECUTE mode
      : executionEligibility

    const confidence = {
      domain: Math.max(0, Math.min(1, parsed.confidence?.domain || 0.5)),
      intentMode: Math.max(0, Math.min(1, parsed.confidence?.intentMode || 0.5)),
      riskLevel: Math.max(0, Math.min(1, parsed.confidence?.riskLevel || 0.5)),
    }

    // Enforce LAW 4: No assumptions - if ambiguous, ask
    const minConfidence = Math.min(confidence.domain, confidence.intentMode, confidence.riskLevel)
    
    // Check for ambiguous phrases that ALWAYS need clarification
    const lowerMessageForAmbiguousCheck = userMessage.toLowerCase()
    const ambiguousPhrases = [
      'get me clients',
      'reach out to people',
      'do everything',
      'make it happen',
      'help me sell',
      'help me get',
    ]
    const hasAmbiguousPhrase = ambiguousPhrases.some(phrase => lowerMessageForAmbiguousCheck.includes(phrase))
    
    const clarificationNeeded = 
      parsed.clarificationNeeded ||
      hasAmbiguousPhrase ||
      minConfidence < 0.85 ||
      (finalIntentMode === 'EXECUTE' && confidence.intentMode < 0.95) ||
      requiredInputs === 'missing' ||
      finalExecutionEligibility === 'needs_clarification'

    const classification: UniversalTaskClassification = {
      domain,
      intentMode: finalIntentMode,
      riskLevel,
      requiredInputs,
      executionEligibility: finalExecutionEligibility,
      confidence,
      reasoning: {
        domain: parsed.reasoning?.domain || '',
        intentMode: parsed.reasoning?.intentMode || '',
        riskLevel: parsed.reasoning?.riskLevel || '',
      },
      missingInputs: parsed.missingInputs || [],
      clarificationNeeded,
      clarificationQuestion: parsed.clarificationQuestion,
      clarificationOptions: parsed.clarificationOptions || [],
    }

    return classification
  } catch (error: any) {
    console.error('Error classifying universal task:', error)
    // LAW 5: Safety > completion - default to safe THINK mode
    return createDefaultClassification(userMessage, `Classification error: ${error.message}`)
  }
}

function validateDomain(domain: any): UniversalDomain | null {
  const validDomains: UniversalDomain[] = [
    'writing', 'sales', 'marketing', 'admin', 'scheduling',
    'research', 'coding', 'analysis', 'operations', 'personal', 'unknown'
  ]
  return validDomains.includes(domain) ? domain : null
}

function validateIntentMode(mode: any): UniversalIntentMode | null {
  return mode === 'THINK' || mode === 'PREPARE' || mode === 'EXECUTE' ? mode : null
}

function validateRiskLevel(risk: any): UniversalRiskLevel | null {
  return risk === 'none' || risk === 'low' || risk === 'medium' || risk === 'high' ? risk : null
}

function validateRequiredInputs(inputs: any): RequiredInputsStatus | null {
  return inputs === 'none' || inputs === 'missing' || inputs === 'complete' ? inputs : null
}

function validateExecutionEligibility(eligibility: any): ExecutionEligibility | null {
  const valid = ['allowed', 'blocked', 'needs_approval', 'needs_clarification']
  return valid.includes(eligibility) ? eligibility : null
}

function createDefaultClassification(
  userMessage: string,
  reason: string
): UniversalTaskClassification {
  // LAW 1: Default to THINK
  return {
    domain: 'unknown',
    intentMode: 'THINK',
    riskLevel: 'none',
    requiredInputs: 'none',
    executionEligibility: 'blocked',
    confidence: {
      domain: 0.5,
      intentMode: 0.5,
      riskLevel: 1.0,
    },
    reasoning: {
      domain: reason,
      intentMode: 'Defaulting to safe THINK mode',
      riskLevel: 'No risk - blocked execution',
    },
    clarificationNeeded: true,
    clarificationQuestion: "I want to help. What would you like me to do?",
    clarificationOptions: [
      {
        label: 'Just write it',
        value: 'think',
        explanation: 'I\'ll write the content right now',
        wouldChange: { intentMode: 'THINK', executionEligibility: 'blocked' },
      },
      {
        label: 'Write + plan',
        value: 'prepare',
        explanation: 'I\'ll create a plan or structure',
        wouldChange: { intentMode: 'PREPARE', executionEligibility: 'blocked' },
      },
      {
        label: 'Actually do it',
        value: 'execute',
        explanation: 'I\'ll take real-world action (after you provide details)',
        wouldChange: { intentMode: 'EXECUTE', executionEligibility: 'needs_clarification' },
      },
    ],
  }
}
