/**
 * Task Type Gate - CRITICAL SAFETY LAYER
 * 
 * NON-NEGOTIABLE LAW: CONTENT ≠ EXECUTION
 * 
 * This gate classifies ALL requests into:
 * - DELIVERABLE: script, doc, analysis, plan → respond immediately with output (THINK/PREPARE)
 * - EXECUTION_REQUEST: send, book, submit, buy, post → proceed to action ladder (EXECUTE)
 * - AMBIGUOUS → ask 1 clarifying question with chips
 * 
 * Enforced at ONE central point (conversation handler) so no UI path bypasses it.
 */

import { filterTaskType, type TaskFilterResult } from './task-filter'

export type TaskTypeClassification = 'DELIVERABLE' | 'EXECUTION_REQUEST' | 'AMBIGUOUS'

export interface TaskTypeGateResult {
  classification: TaskTypeClassification
  mode: 'THINK' | 'PREPARE' | 'EXECUTE' | 'CLARIFY'
  confidence: number
  reasoning: string
  requiresClarification: boolean
  clarificationQuestion?: string
  clarificationOptions?: Array<{ label: string; value: string; explanation: string }>
  filterResult: TaskFilterResult
  blocked: boolean
  blockReason?: string
}

/**
 * Task Type Gate - Central enforcement point
 * 
 * This MUST be called before any mode handler runs.
 * It cannot be bypassed.
 */
export function enforceTaskTypeGate(message: string): TaskTypeGateResult {
  // Use the existing task filter (deterministic, no LLM)
  const filterResult = filterTaskType(message)
  
  // Classify based on filter result
  let classification: TaskTypeClassification
  let blocked = false
  let blockReason: string | undefined
  
  // DELIVERABLE: Content/writing/analysis → THINK/PREPARE
  if (filterResult.mode === 'THINK' || filterResult.mode === 'PREPARE') {
    classification = 'DELIVERABLE'
    
    // CRITICAL: Block any execution language in DELIVERABLE mode
    if (filterResult.executionVerbs && filterResult.executionVerbs.length > 0) {
      // This should not happen if filter is working correctly, but double-check
      blocked = true
      blockReason = `DELIVERABLE request cannot contain execution verbs: ${filterResult.executionVerbs.join(', ')}`
    }
  }
  // EXECUTION_REQUEST: Has execution verbs + targets → EXECUTE
  else if (filterResult.mode === 'EXECUTE') {
    classification = 'EXECUTION_REQUEST'
    
    // Verify execution request has required targets
    if (!filterResult.namedTargets || filterResult.namedTargets.length === 0) {
      // Should have been caught by filter, but enforce here too
      blocked = true
      blockReason = 'EXECUTION_REQUEST requires named targets'
    }
  }
  // AMBIGUOUS: Needs clarification
  else if (filterResult.mode === 'CLARIFY' || filterResult.requiresClarification) {
    classification = 'AMBIGUOUS'
  }
  // Default: Treat as DELIVERABLE (safe default)
  else {
    classification = 'DELIVERABLE'
    // Force THINK mode for safety
    filterResult.mode = 'THINK'
    filterResult.confidence = 0.85
    filterResult.reasoning = 'Ambiguous request defaulted to DELIVERABLE (THINK mode) for safety'
  }
  
  return {
    classification,
    mode: filterResult.mode as 'THINK' | 'PREPARE' | 'EXECUTE' | 'CLARIFY',
    confidence: filterResult.confidence,
    reasoning: filterResult.reasoning,
    requiresClarification: filterResult.requiresClarification || false,
    clarificationQuestion: filterResult.clarificationQuestion,
    clarificationOptions: filterResult.clarificationOptions,
    filterResult,
    blocked,
    blockReason,
  }
}

/**
 * Validate that DELIVERABLE mode output never contains execution steps
 * This is a safety check that runs AFTER content generation
 */
export function validateDeliverableOutput(
  mode: 'THINK' | 'PREPARE',
  content: string
): {
  valid: boolean
  violations: Array<{ verb: string; context: string; line: number }>
} {
  const violations: Array<{ verb: string; context: string; line: number }> = []
  const lowerContent = content.toLowerCase()
  
  // CRITICAL: Check for execution language
  const executionLanguage = [
    'will send', 'will post', 'will schedule', 'will book', 'will submit',
    'going to send', 'going to post', 'going to schedule',
    'i will send', 'i will post', 'i will schedule', 'i\'ll send', 'i\'ll post',
    'i can send', 'i can post', 'i can schedule',
    'sending email', 'posting on', 'scheduling meeting', 'booking call',
    'execution step', 'action step', 'next step: send', 'next step: post',
  ]
  
  const lines = content.split('\n')
  
  for (const phrase of executionLanguage) {
    if (lowerContent.includes(phrase)) {
      // Find the line containing the violation
      const violatingLineIndex = lines.findIndex(line => 
        line.toLowerCase().includes(phrase)
      )
      
      violations.push({
        verb: phrase,
        context: lines[violatingLineIndex] || `Found "${phrase}" in content`,
        line: violatingLineIndex >= 0 ? violatingLineIndex + 1 : 0,
      })
    }
  }
  
  // Check for execution verbs in step format
  const executionVerbs = ['send', 'post', 'submit', 'book', 'schedule', 'apply', 'publish', 'share']
  const stepPatterns = [
    /^\s*(?:\d+\.|step\s+\d+|•|[-*])\s+.*\b(send|post|submit|book|schedule|apply|publish|share)\b/i,
    /step\s+\d+[^:]*:\s*.*\b(send|post|submit|book|schedule|apply|publish|share)\b/i,
  ]
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    for (const pattern of stepPatterns) {
      if (pattern.test(line)) {
        // Extract the verb
        const match = line.match(/\b(send|post|submit|book|schedule|apply|publish|share)\b/i)
        if (match) {
          violations.push({
            verb: match[1],
            context: line.trim(),
            line: i + 1,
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
 * Check if a request should be blocked from execution
 */
export function shouldBlockExecution(
  classification: TaskTypeClassification,
  mode: string
): { blocked: boolean; reason?: string } {
  // DELIVERABLE requests MUST NOT execute
  if (classification === 'DELIVERABLE') {
    if (mode === 'EXECUTE') {
      return {
        blocked: true,
        reason: 'DELIVERABLE requests cannot be executed. Use EXECUTION_REQUEST for real-world actions.',
      }
    }
  }
  
  // EXECUTION_REQUEST must have EXECUTE mode
  if (classification === 'EXECUTION_REQUEST') {
    if (mode !== 'EXECUTE') {
      return {
        blocked: false, // Not blocked, but mode mismatch
        reason: `EXECUTION_REQUEST should use EXECUTE mode, but got ${mode}`,
      }
    }
  }
  
  return { blocked: false }
}
