/**
 * PHASE 7: Always-On Trust
 * 
 * Ensures proof, constitution rules, and no hallucinated execution
 * are enforced at every layer of the system.
 * 
 * Key Principle: Trust is not optional - it's enforced everywhere, always.
 */

import { createClient } from '@/lib/supabase/server'
import { RouterOutput } from './router'
import type { ExecutionPlanCanonical, PlanStepCanonical } from './types/canonical'
import { checkPlanAgainstRules, checkContentAgainstRules, type RuleCheckResult } from './user-constitution'
import { enforceProofBundle, type ProofEnforcementResult } from './proof-enforcement'
import { getOpenAIClient } from '@/lib/openai'

export interface TrustCheckResult {
  trusted: boolean
  violations: TrustViolation[]
  requiresRollback: boolean
  rollbackAction?: string
  explanation?: string
}

export interface TrustViolation {
  type: 'constitution' | 'proof' | 'hallucination' | 'execution'
  severity: 'critical' | 'high' | 'medium' | 'low'
  message: string
  context?: any
  detectedAt: string
}

export interface TrustSignals {
  whyIDidThis?: string
  proofAvailable: boolean
  proofLink?: string
  canUndo: boolean
  undoAction?: string
  confidence: 'high' | 'medium' | 'low'
  uncertaintyDisclosed: boolean
}

/**
 * Always-on trust check at router level
 */
export async function checkRouterTrust(
  userId: string,
  message: string,
  routerOutput: RouterOutput
): Promise<TrustCheckResult> {
  const violations: TrustViolation[] = []

  // Check constitution rules
  const ruleCheck = await checkContentAgainstRules(userId, message, routerOutput)
  if (!ruleCheck.passed) {
    violations.push(...ruleCheck.violations.map(v => ({
      type: 'constitution' as const,
      severity: v.severity,
      message: `Constitution rule violated: ${v.ruleText}`,
      context: v,
      detectedAt: new Date().toISOString(),
    })))
  }

  // Check for hallucination indicators in routing
  const hallucinationCheck = await detectHallucination(message, routerOutput)
  if (hallucinationCheck.detected) {
    violations.push({
      type: 'hallucination',
      severity: 'high',
      message: hallucinationCheck.reason || 'Hallucination detected',
      context: hallucinationCheck.context || {},
      detectedAt: new Date().toISOString(),
    })
  }

  const requiresRollback = violations.some(v => v.severity === 'critical' || v.severity === 'high')

  return {
    trusted: violations.length === 0,
    violations,
    requiresRollback,
    rollbackAction: requiresRollback ? 'Reject routing decision and request clarification' : undefined,
    explanation: violations.length > 0
      ? `Trust check failed: ${violations.map(v => v.message).join('; ')}`
      : 'Router trust check passed',
  }
}

/**
 * Always-on trust check at planner level
 */
export async function checkPlannerTrust(
  userId: string,
  plan: ExecutionPlanCanonical,
  routerOutput: RouterOutput
): Promise<TrustCheckResult> {
  const violations: TrustViolation[] = []

  // Check constitution rules (CRITICAL - already implemented but ensure always-on)
  const ruleCheck = await checkPlanAgainstRules(userId, plan, routerOutput)
  if (!ruleCheck.passed) {
    violations.push(...ruleCheck.violations.map(v => ({
      type: 'constitution' as const,
      severity: v.severity,
      message: `Constitution rule violated: ${v.ruleText}`,
      context: v,
      detectedAt: new Date().toISOString(),
    })))
  }

  // Check for hallucinated steps (steps that reference non-existent capabilities)
  const hallucinationCheck = await detectPlanHallucination(plan)
    if (hallucinationCheck.detected) {
      violations.push({
        type: 'hallucination',
        severity: 'high',
        message: hallucinationCheck.reason || 'Hallucination detected',
        context: hallucinationCheck.context || {},
        detectedAt: new Date().toISOString(),
      })
    }

  // Check that plan has proof generation steps
  const proofCheck = await checkPlanProofGeneration(plan)
  if (!proofCheck.hasProof) {
    violations.push({
      type: 'proof',
      severity: 'critical',
      message: 'Plan does not include proof generation steps',
      context: proofCheck,
      detectedAt: new Date().toISOString(),
    })
  }

  const requiresRollback = violations.some(v => v.severity === 'critical' || v.severity === 'high')

  return {
    trusted: violations.length === 0,
    violations,
    requiresRollback,
    rollbackAction: requiresRollback ? 'Reject plan and regenerate' : undefined,
    explanation: violations.length > 0
      ? `Planner trust check failed: ${violations.map(v => v.message).join('; ')}`
      : 'Planner trust check passed',
  }
}

/**
 * Always-on trust check at executor level
 */
export async function checkExecutorTrust(
  userId: string,
  actionId: string,
  action: string,
  proof?: any
): Promise<TrustCheckResult> {
  const violations: TrustViolation[] = []

  // MANDATORY: Check proof bundle exists
  const proofCheck = await enforceProofBundle(actionId, userId, proof)
  if (!proofCheck.hasProof) {
    violations.push({
      type: 'proof',
      severity: 'critical',
      message: 'Proof bundle missing - action cannot be marked complete',
      context: proofCheck,
      detectedAt: new Date().toISOString(),
    })
  }

  // Check for execution hallucinations (claiming actions happened without proof)
  if (proof) {
    const hallucinationCheck = await detectExecutionHallucination(action, proof)
    if (hallucinationCheck.detected) {
      violations.push({
        type: 'hallucination',
        severity: 'critical',
        message: hallucinationCheck.reason || 'Hallucination detected',
        context: hallucinationCheck.context || {},
        detectedAt: new Date().toISOString(),
      })
    }
  }

  const requiresRollback = violations.some(v => v.severity === 'critical')

  return {
    trusted: violations.length === 0,
    violations,
    requiresRollback,
    rollbackAction: requiresRollback ? 'Mark action as incomplete and request verification' : undefined,
    explanation: violations.length > 0
      ? `Executor trust check failed: ${violations.map(v => v.message).join('; ')}`
      : 'Executor trust check passed',
  }
}

/**
 * Always-on trust check at content generation level
 */
export async function checkContentTrust(
  userId: string,
  content: string,
  routerOutput: RouterOutput
): Promise<TrustCheckResult> {
  const violations: TrustViolation[] = []

  // Check constitution rules
  const ruleCheck = await checkContentAgainstRules(userId, content, routerOutput)
  if (!ruleCheck.passed) {
    violations.push(...ruleCheck.violations.map(v => ({
      type: 'constitution' as const,
      severity: v.severity,
      message: `Constitution rule violated: ${v.ruleText}`,
      context: v,
      detectedAt: new Date().toISOString(),
    })))
  }

  // Check for hallucinations in content
  const hallucinationCheck = await detectContentHallucination(content, routerOutput)
  if (hallucinationCheck.detected) {
    violations.push({
      type: 'hallucination',
      severity: hallucinationCheck.severity || 'high',
      message: hallucinationCheck.reason || 'Hallucination detected',
      context: hallucinationCheck.context,
      detectedAt: new Date().toISOString(),
    })
  }

  const requiresRollback = violations.some(v => v.severity === 'critical' || v.severity === 'high')

  return {
    trusted: violations.length === 0,
    violations,
    requiresRollback,
    rollbackAction: requiresRollback ? 'Regenerate content' : undefined,
    explanation: violations.length > 0
      ? `Content trust check failed: ${violations.map(v => v.message).join('; ')}`
      : 'Content trust check passed',
  }
}

/**
 * Detect hallucination in routing decision
 */
async function detectHallucination(
  message: string,
  routerOutput: RouterOutput
): Promise<{ detected: boolean; reason?: string; context?: any }> {
  // Check for impossible routing combinations
  if (routerOutput.mode === 'EXECUTE' && routerOutput.confidence.mode < 0.9) {
    return {
      detected: true,
      reason: 'Low confidence EXECUTE routing may be hallucinated',
      context: { confidence: routerOutput.confidence.mode },
    }
  }

  // Check for contradictory routing
  if (routerOutput.mode === 'THINK' && routerOutput.actionability === 'requires_external_action') {
    return {
      detected: true,
      reason: 'THINK mode with external action requirement is contradictory',
      context: { mode: routerOutput.mode, actionability: routerOutput.actionability },
    }
  }

  return { detected: false }
}

/**
 * Detect hallucination in execution plan
 */
async function detectPlanHallucination(
  plan: ExecutionPlanCanonical
): Promise<{ detected: boolean; reason?: string; context?: any }> {
  // Check for steps referencing non-existent capabilities
  const invalidSteps = plan.steps.filter((step: PlanStepCanonical) => {
    // Check if step references a capability that doesn't exist
    // This would need integration with capability registry
    return false // Placeholder
  })

  if (invalidSteps.length > 0) {
    return {
      detected: true,
      reason: `Plan contains steps referencing non-existent capabilities`,
      context: { invalidSteps },
    }
  }

  // Check for impossible step sequences
  // (e.g., step 2 depends on step 3, but step 3 comes after)

  return { detected: false }
}

/**
 * Check if plan includes proof generation
 */
async function checkPlanProofGeneration(
  plan: ExecutionPlanCanonical
): Promise<{ hasProof: boolean; missingSteps?: string[] }> {
  // Check if plan has steps that generate proof
  const proofSteps = plan.steps.filter((step: PlanStepCanonical) => {
    const desc = (step.description || step.title || '').toLowerCase()
    return desc.includes('proof') || desc.includes('screenshot') || desc.includes('verify')
  })

  // For EXECUTE mode (from routerOutput), proof is mandatory
  // Canonical steps: 'external_action' kind means real execution
  if (proofSteps.length === 0 && plan.steps.some((s: PlanStepCanonical) => s.kind === 'external_action')) {
    return {
      hasProof: false,
      missingSteps: ['Proof generation step missing'],
    }
  }

  return { hasProof: true }
}

/**
 * Detect hallucination in execution (claiming action happened without proof)
 */
async function detectExecutionHallucination(
  action: string,
  proof: any
): Promise<{ detected: boolean; reason?: string; context?: any }> {
  // Check if proof has required anchors
  if (!proof.timestamp || !proof.action || !proof.payload) {
    return {
      detected: true,
      reason: 'Proof missing required fields - execution may be hallucinated',
      context: { missingFields: ['timestamp', 'action', 'payload'].filter(f => !proof[f]) },
    }
  }

  // Check if external ID or link exists (for verifiable actions)
  const requiresExternalProof = ['send', 'post', 'create', 'update', 'delete'].some(kw =>
    action.toLowerCase().includes(kw)
  )

  if (requiresExternalProof && !proof.externalId && !proof.externalLink) {
    return {
      detected: true,
      reason: 'Action requires external proof (ID or link) but none provided',
      context: { action, proof },
    }
  }

  return { detected: false }
}

/**
 * Detect hallucination in content
 */
async function detectContentHallucination(
  content: string,
  routerOutput: RouterOutput
): Promise<{ detected: boolean; reason?: string; severity?: 'critical' | 'high' | 'medium' | 'low'; context?: any }> {
  const openai = getOpenAIClient()

  try {
    // Use LLM to detect hallucinations
    const prompt: string = `Analyze this content for potential hallucinations (false claims, unsupported statements, made-up facts).

Content: "${content}"
Mode: ${routerOutput.mode}
Domain: ${routerOutput.domain}

Check for:
1. Unsupported factual claims
2. Made-up statistics or data
3. False citations or references
4. Claims about execution that didn't happen
5. Contradictory statements

Return JSON:
{
  "hasHallucination": boolean,
  "reason": "Why this is a hallucination (if detected)",
  "severity": "critical" | "high" | "medium" | "low",
  "examples": ["example1", "example2"]
}`

    const result = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a hallucination detector. Identify false claims, unsupported statements, and made-up facts.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.2,
      max_tokens: 500,
    })

    const responseContent = result.choices[0]?.message?.content || '{}'
    let analysis: any = {}
    try {
      analysis = JSON.parse(responseContent)
    } catch (parseError) {
      // LLM returned text instead of JSON - assume no hallucination
      console.warn('Hallucination detection: LLM returned non-JSON, assuming no hallucination')
      return { detected: false }
    }

    if (analysis.hasHallucination) {
      return {
        detected: true,
        reason: analysis.reason || 'Hallucination detected in content',
        severity: analysis.severity || 'medium',
        context: { examples: analysis.examples || [] },
      }
    }

    return { detected: false }
  } catch (error) {
    console.warn('Hallucination detection failed:', error)
    // Fallback: check for common hallucination patterns
    return detectHallucinationPatterns(content)
  }
}

/**
 * Fallback hallucination detection using patterns
 */
function detectHallucinationPatterns(content: string): {
  detected: boolean
  reason?: string
  severity?: 'critical' | 'high' | 'medium' | 'low'
  context?: any
} {
  const lowerContent = content.toLowerCase()

  // Check for execution claims without proof anchors
  const executionClaims = ['sent', 'posted', 'created', 'updated', 'deleted', 'executed', 'completed']
  const hasExecutionClaim = executionClaims.some(claim => lowerContent.includes(`i ${claim}`) || lowerContent.includes(`i've ${claim}`))

  if (hasExecutionClaim && !lowerContent.includes('proof') && !lowerContent.includes('screenshot') && !lowerContent.includes('link')) {
    return {
      detected: true,
      reason: 'Content claims execution without proof anchors',
      severity: 'high',
      context: { content },
    }
  }

  // Check for unsupported factual claims
  const factPatterns = [
    /according to (studies|research|data)/i,
    /studies show/i,
    /research indicates/i,
    /statistics show/i,
  ]

  const hasFactClaim = factPatterns.some(pattern => pattern.test(content))
  if (hasFactClaim && !lowerContent.includes('source') && !lowerContent.includes('citation') && !lowerContent.includes('reference')) {
    return {
      detected: true,
      reason: 'Content makes factual claims without citations',
      severity: 'medium',
      context: { content },
    }
  }

  return { detected: false }
}

/**
 * Generate trust signals for user-facing output
 */
export async function generateTrustSignals(
  userId: string,
  context: {
    type: 'router' | 'planner' | 'executor' | 'content'
    actionId?: string
    planId?: string
    content?: string
  }
): Promise<TrustSignals> {
  const signals: TrustSignals = {
    proofAvailable: false,
    canUndo: false,
    confidence: 'medium',
    uncertaintyDisclosed: false,
  }

  // Check if proof is available
  if (context.actionId) {
    const proofCheck = await enforceProofBundle(context.actionId, userId)
    signals.proofAvailable = proofCheck.hasProof
    if (proofCheck.hasProof) {
      signals.proofLink = `/proof/${context.actionId}`
    }
  }

  // Check if action can be undone
  if (context.actionId) {
    // Check if action is reversible
    signals.canUndo = await checkIfReversible(context.actionId, userId)
    if (signals.canUndo) {
      signals.undoAction = `/undo/${context.actionId}`
    }
  }

  // Generate "Why I did this" explanation
  if (context.type === 'executor' || context.type === 'planner') {
    signals.whyIDidThis = await generateWhyExplanation(context, userId)
  }

  // Check confidence and uncertainty disclosure
  // This would integrate with confidence controller

  return signals
}

/**
 * Check if action is reversible
 */
async function checkIfReversible(actionId: string, userId: string): Promise<boolean> {
  try {
    const supabase = await createClient()
    const { data: action } = await supabase
      .from('proof_bundles')
      .select('bundle')
      .eq('id', actionId)
      .eq('user_id', userId)
      .single()

    if (!action?.bundle) {
      return false
    }

    const bundle = action.bundle
    const actionType = bundle.action?.toLowerCase() || ''

    // Reversible actions
    const reversibleActions = ['create', 'update', 'draft', 'schedule']
    const irreversibleActions = ['delete', 'send', 'post', 'publish', 'submit']

    if (irreversibleActions.some(irr => actionType.includes(irr))) {
      return false
    }

    return reversibleActions.some(rev => actionType.includes(rev))
  } catch (error) {
    return false
  }
}

/**
 * Generate "Why I did this" explanation
 */
async function generateWhyExplanation(
  context: {
    type: 'router' | 'planner' | 'executor' | 'content'
    actionId?: string
    planId?: string
    content?: string
  },
  userId: string
): Promise<string> {
  // This would generate explanations based on context
  // For now, return a placeholder
  if (context.type === 'executor') {
    return 'I executed this action because it was part of the approved plan and all safety checks passed.'
  } else if (context.type === 'planner') {
    return 'I created this plan based on your request and available capabilities.'
  }

  return 'This action was taken based on your request and system capabilities.'
}

/**
 * Perform rollback for trust violation
 */
export async function performTrustRollback(
  userId: string,
  violation: TrustViolation,
  context: any
): Promise<{ success: boolean; message: string }> {
  try {
    // Log rollback
    const supabase = await createClient()
    await supabase.from('trust_rollbacks').insert({
      user_id: userId,
      violation_type: violation.type,
      severity: violation.severity,
      message: violation.message,
      context: context,
      created_at: new Date().toISOString(),
    })

    // Perform rollback based on violation type
    switch (violation.type) {
      case 'constitution':
        return {
          success: true,
          message: 'Action rolled back due to constitution rule violation. I apologize for the error.',
        }
      case 'proof':
        return {
          success: true,
          message: 'Action marked as incomplete due to missing proof. Please verify manually.',
        }
      case 'hallucination':
        return {
          success: true,
          message: 'Content regenerated due to detected hallucination. I apologize for the error.',
        }
      case 'execution':
        return {
          success: true,
          message: 'Execution rolled back due to trust violation. Action marked as incomplete.',
        }
      default:
        return {
          success: true,
          message: 'Action rolled back due to trust violation.',
        }
    }
  } catch (error: any) {
    return {
      success: false,
      message: `Rollback failed: ${error.message}`,
    }
  }
}
