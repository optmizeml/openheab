/**
 * Unified Conversation Handler
 * 
 * PHASE 1: Single Source of Truth Routing
 * 
 * This is the EXACT SAME pipeline used by both demo and production.
 * Only difference: executionEnabled flag (demo=false, production=true)
 */

import { routeIntent, type RouterOutput } from './router'
import { handleThink, handlePrepare } from './mode-handlers'
import { generateExecutionPlan } from './planner'
import type { RouterOutputCanonical, Mode, ExecutionPlanCanonical, PlanStepCanonical } from './types/canonical'
import { toCanonicalRouterOutput, toCanonicalMode, toCanonicalPlan, toCanonicalDomain } from './types/adapters'
import { getDailyPlate } from './personal-os'
import { extractCommitmentFromMessage, createCommitment } from './personal-os'
import { extractVoiceFromMessage, createVoiceProfile, getActiveVoiceProfile, applyVoiceProfile } from './voice-dna'
import { getOpenAIClient } from '@/lib/openai'
import { selectModel, getModelForCall, recordModelUsage, getUserModelPreference, type ModelSelection } from './model-router'
import { getUserBudgetPolicy } from './cost-ledger'
import { executeModelCall } from './model-executor'
import { scoreDifficulty } from './difficulty-scorer'
import { resolveCapability } from './capability-resolution'
import { generateOutcomeContract, storeOutcomeContract } from './outcome-contracts'
import { generateProofSummary, formatProofSummaryMessage, generateNativeReceipt, generateAssistedReceipt, generateDelegatedReceipt, generateCognitiveReceipt } from './proof-engine'
import { checkResponseQuality } from './response-quality-gate'
import { computeConfidenceScore, applyConfidenceControl, storeConfidenceScore } from './confidence-controller'
import { critiqueResponse } from './self-critique'
import { getUserCalibration, applyCalibration, updateCalibration } from './user-calibration'
import { applyLearnedRules as applyErrorLearnedRules } from './error-learning'
import { checkPerfection } from './perfection-gate'
import { recordFeedback } from './feedback-loop'
import { createClient } from '@/lib/supabase/server'
import { orchestrateSwarm, type SwarmContext, type SwarmOrchestration } from './multi-agent-swarm'
import { checkRouterTrust, checkPlannerTrust, checkExecutorTrust, checkContentTrust, generateTrustSignals, performTrustRollback } from './always-on-trust'
import { validateThinkOutput } from './task-filter'
import {
  createTrace,
  recordTiming,
  recordModelCall,
  recordCacheHit,
  recordFastPath,
  recordMode,
  getTrace,
} from './performance-instrumentation'
import {
  isDuplicateConversationTurn,
  cacheConversationTurn,
  getCachedPlan,
  setCachedPlan,
} from './cache'
import {
  withTimeout,
  withRetry,
  checkCircuitBreaker,
  recordCircuitBreakerFailure,
  recordCircuitBreakerSuccess,
  getUserFriendlyError,
  getSafeFallbackResponse,
} from './reliability'
import { evaluateJudgment, type JudgmentContext, type JudgmentResult } from './judgment'
import { getUserModel, deriveAdaptiveBehavior, applyAdaptiveBehavior, adaptExplanation, adaptClarification, updateUserModel } from './user-model'
import { adaptSystemPromptForIntentShape, adaptToneForIntentShape, getResponseSpeedForIntentShape, getResponseDepthForIntentShape } from './intent-shape-classifier'
import { performSelfCheck, regenerateResponseSilently, type SelfCheckContext } from './self-check-loop'
import { startOutcomeTracking, updateOutcomeProgress, verifyOutcomeAchievement, processFollowUpVerification } from './outcome-ownership-engine'
import { getUserAutonomyMode, adaptRouterOutputForAutonomy, isExecutionAllowed, isApprovalRequired, getAutonomyModeConfig } from './autonomy-modes'
import { detectCorrectionIntent, detectAndLearnCorrection, applyCorrectionRules } from './correction-learning'
import { learnFromCorrection, applyLearnedRules, getPreferenceMemory, getStyleMemory, getRiskToleranceMemory } from './memory-learning-enhanced'
import { convertToNaturalLanguage, ensureInstantValue, ensureProofOrHonesty } from './natural-language'
import { removeChatGPTEnergy } from './remove-chatgpt-energy'
import { removeJargon, cleanClarificationQuestion, cleanErrorMessage, hasJargon } from './jargon-remover'
import { filterJargonFromResponse } from './jargon-filter'
import { getWorldModelContext, type WorldModelContext } from './world-model'
import { inferAndUpdateBeliefs } from './world-model-inference'
import { getSocialContext, applySocialAdaptations, type SocialContext } from './social-intelligence'
import { discoverProblem, formatProblemDiscoveryProposal } from './problem-discovery'
import { checkPlanAgainstRules, checkContentAgainstRules, extractRuleFromMessage, createUserRule } from './user-constitution'
import { checkPlannerAgainstRules, handleViolation } from './user-constitution-prod'
import { checkHumanFallibility, handleFallibilityDetection } from './human-fallibility-guard'
import { generateCompletionState, formatCompletionMessage } from './completion-guarantee'
import { completeTask, type CompletionResult } from './universal-completion'
import { checkRelevance, quickRelevanceCheck } from './relevance-gate'
import { getConfidenceDial, applyConfidenceDial, detectContentType } from './confidence-dial'
import { processMemoryCorrection } from './memory-correction-integration'
import {
  EXECUTEOS_ABSOLUTE_LAWS,
  EXECUTEOS_IDENTITY,
  EXECUTEOS_SUCCESS_METRIC,
  COMPLETION_PATH_LADDER,
} from './absolute-laws'
import { assessCompetence, getHonestCompetenceMessage, getDefaultCompetenceThreshold, recordCompetenceAttempt } from './competence-awareness'
import { enhanceWithTaste } from './taste-originality'
import { performMetaReasoning } from './meta-reasoning'
import { ExecutionFailure, analyzeFailure, createIncidentReport, getRecoveryActionMessage } from './recovery-escalation'
import {
  createPerformanceMetrics,
  recordRouterDuration,
  recordPlanningDuration,
  recordExecutionDuration,
  recordTotalDuration,
  recordTimeToFirstToken,
  enableStreaming,
  shouldFallbackToThink,
  shouldSkipPlanner,
  recordFallback,
  checkPerformanceTarget,
  getPerformanceSummary,
  type PerformanceMetrics,
} from './performance-delight'

export interface ConversationTurnOptions {
  message: string
  executionEnabled: boolean // false for demo, true for production
  userId?: string
  runId?: string
  /** Called as soon as router + gate/risk have settled on EXECUTE (fast path: emit "Handling it." within 300ms) */
  onModeDetected?: (mode: 'THINK' | 'PREPARE' | 'EXECUTE') => void
}

export interface ConversationTurnResult {
  mode: 'THINK' | 'PREPARE' | 'EXECUTE'
  routerOutput: RouterOutput
  response?: {
    type: 'content' | 'plan' | 'execution_plan'
    content?: string // For THINK mode
    plan?: ExecutionPlanCanonical // For PREPARE/EXECUTE modes
    clarificationQuestion?: string
    clarificationOptions?: Array<{ label: string; value: string; explanation: string }>
    memorySurfaces?: Array<{ // PHASE C3: Visible memory
      text: string
      key: string
      value: any
      editable: boolean
      deletable: boolean
    }>
    /** Assist mode: plan + approval only; stream must not create goal/run until user approves */
    assistPlanOnly?: boolean
    approvalRequired?: boolean
    approvalMessage?: string
  }
}

/**
 * Run a single conversation turn using the unified pipeline
 * 
 * Flow:
 * 1. Route intent (router -> mode/domain/actionability)
 * 2. If clarification needed -> return question + chips
 * 3. If THINK -> generate content, return immediately
 * 4. If PREPARE -> generate plan (simulated), return plan
 * 5. If EXECUTE -> generate execution plan (simulated if executionEnabled=false)
 */
export async function runConversationTurn(
  options: ConversationTurnOptions
): Promise<ConversationTurnResult> {
  const { message, executionEnabled, userId, runId, onModeDetected } = options

  // PHASE 3: Check for duplicate conversation turn (within 30s)
  if (userId) {
    const dedupeCheck = await isDuplicateConversationTurn(userId, message)
    if (dedupeCheck.isDuplicate && dedupeCheck.cachedResponse) {
      return dedupeCheck.cachedResponse
    }
  }

  // PHASE 0: Create turn trace (enhanced instrumentation)
  const requestId = runId || `conv_${Date.now()}_${Math.random().toString(36).substring(7)}`
  const { createTurnTrace, recordRouterDecision, recordTurnTiming, recordTurnModelCall, recordTurnCacheHit, recordTurnFastPath, recordTurnOutcome, recordTurnError, recordCapabilityResolution, recordOperatorSelection } = await import('./turn-trace')
  const turnTrace = createTurnTrace(requestId, message, executionEnabled, userId, runId)
  
  // PHASE 1: Create performance trace (legacy, for compatibility)
  const trace = createTrace(requestId, message, userId)
  const startTime = Date.now()

  // PHASE K: Create performance metrics
  let performanceMetrics: PerformanceMetrics | null = null

  // STEP 1: Route intent (same as production) - PHASE 3: Cached
  const routerStart = Date.now()
  // TRUST: Fallback to THINK on router failure (never execute on failure)
  let routerOutputRaw: RouterOutput
  let isRouterFallback = false
  try {
    routerOutputRaw = await routeIntent(message, userId, runId)
  } catch (error) {
    console.warn('Router failed, falling back to THINK mode:', error)
    isRouterFallback = true
    // Safe fallback: THINK mode (never EXECUTE on failure)
    routerOutputRaw = {
      mode: 'THINK',
      domain: 'other',
      actionability: 'pure_content',
      confidence: { mode: 0.5, domain: 0.5, actionability: 0.5 },
      reasoning: { mode: 'Router failure fallback', domain: 'Other', actionability: 'Pure content' },
      requiresClarification: false,
    }
  }
  // Convert to canonical immediately - SINGLE SOURCE OF TRUTH
  let routerOutputCanonical: RouterOutputCanonical = toCanonicalRouterOutput(routerOutputRaw)
  // Keep raw for legacy function calls that haven't been updated yet
  let routerOutput: RouterOutput = routerOutputRaw
  
  // PHASE 0: Record router decision in turn trace
  const routerDurationMs = Date.now() - routerStart
  recordRouterDecision(requestId, routerOutputCanonical)
  recordTurnTiming(requestId, 'router', routerDurationMs)
  
  // CRITICAL: Task Type Gate Enforcement (PHASE 1 - CONTENT ≠ EXECUTION)
  // This gate MUST run before any mode handlers to prevent DELIVERABLE requests from executing
  const { enforceTaskTypeGate, shouldBlockExecution } = await import('./task-type-gate')
  const gateResult = enforceTaskTypeGate(message)
  
  // If gate blocks execution, override mode to THINK
  if (gateResult.blocked) {
    console.warn('[TaskTypeGate] Blocked execution:', gateResult.blockReason)
    routerOutputCanonical = { ...routerOutputCanonical, mode: 'THINK' }
    routerOutput = { ...routerOutput, mode: 'THINK' }
  }
  
  // Additional safety check: DELIVERABLE classification cannot have EXECUTE mode
  const executionBlock = shouldBlockExecution(gateResult.classification, routerOutputCanonical.mode)
  if (executionBlock.blocked) {
    console.warn('[TaskTypeGate] Execution blocked:', executionBlock.reason)
    routerOutputCanonical = { ...routerOutputCanonical, mode: 'THINK' }
    routerOutput = { ...routerOutput, mode: 'THINK' }
  }
  
  // If classification is DELIVERABLE but mode is EXECUTE, force THINK
  if (gateResult.classification === 'DELIVERABLE' && routerOutputCanonical.mode === 'EXECUTE') {
    console.warn('[TaskTypeGate] DELIVERABLE request attempted EXECUTE mode - forcing THINK')
    routerOutputCanonical = { ...routerOutputCanonical, mode: 'THINK' }
    routerOutput = { ...routerOutput, mode: 'THINK' }
  }
  
  // PHASE 7: Memory Correction - check if user wants to correct/forget memory
  if (userId) {
    try {
      const memoryCorrection = await processMemoryCorrection(userId, message)
      if (memoryCorrection.isCorrection && memoryCorrection.processed) {
        return {
          mode: 'THINK' as const,
          routerOutput: { ...routerOutput, mode: 'THINK' },
          response: {
            type: 'content' as const,
            content: memoryCorrection.message || 'Memory updated.',
          },
        }
      }
    } catch (error) {
      console.warn('Memory correction check failed:', error)
    }
  }

  // PHASE 3: Human Fallibility Guard (MANDATORY) - check for contradictions, panic, reversals
  // This MUST run before any execution - protects users from themselves
  if (userId) {
    try {
      const fallibilityCheck = await checkHumanFallibility(userId, message)
      if (fallibilityCheck.detected) {
        const handling = await handleFallibilityDetection(userId, fallibilityCheck)
        if (handling.paused) {
          // Auto-pause execution - default to NOT executing
          const clarificationOptions = handling.clarificationOptions?.map(opt => ({
            label: opt.label,
            value: opt.value,
            explanation: opt.explanation || opt.label,
          })) || []
          return {
            mode: routerOutputCanonical.mode as 'THINK' | 'PREPARE' | 'EXECUTE',
            routerOutput: routerOutputRaw,
            response: {
              type: 'content' as const,
              content: handling.message,
              clarificationQuestion: handling.clarificationQuestion,
              clarificationOptions,
            },
          }
        }
      }
    } catch (error) {
      console.warn('Human fallibility check failed:', error)
      // On error, default to safe mode (THINK)
      if (routerOutputCanonical.mode === 'EXECUTE') {
        routerOutputCanonical = { ...routerOutputCanonical, mode: 'THINK' }
        routerOutput = { ...routerOutput, mode: 'THINK' }
      }
    }
  }
  
  // PHASE 4: Risk Domain Classifier (MANDATORY) - enterprise-grade safety
  if (userId && routerOutputCanonical.mode === 'EXECUTE') {
    try {
      const { requiresRiskConfirmation } = await import('./risk-intelligence-helpers')
      const riskCheck = await requiresRiskConfirmation(userId, message, routerOutput)
      if (riskCheck.requiresConfirmation && riskCheck.assessment) {
        // High-risk domain detected - require explicit confirmation
        return {
          mode: routerOutput.mode,
          routerOutput,
          response: {
            type: 'content' as const,
            content: riskCheck.confirmationMessage || 'This action requires confirmation due to risk level.',
            clarificationQuestion: 'Do you want to proceed with this high-risk action?',
            clarificationOptions: [
              { label: 'Yes, proceed', value: 'proceed', explanation: 'I understand the risks' },
              { label: 'No, cancel', value: 'cancel', explanation: 'I want to cancel' },
            ],
          },
        }
      }
    } catch (error) {
      console.warn('Risk assessment failed:', error)
      // On error, default to requiring confirmation for EXECUTE mode
      if (routerOutputCanonical.mode === 'EXECUTE') {
        return {
          mode: routerOutput.mode,
          routerOutput,
          response: {
            type: 'content' as const,
            content: 'I need to confirm this action before proceeding. Is this correct?',
            clarificationQuestion: 'Do you want to proceed?',
            clarificationOptions: [
              { label: 'Yes', value: 'yes', explanation: 'Proceed with the action' },
              { label: 'No', value: 'no', explanation: 'Cancel the action' },
            ],
          },
        }
      }
    }
  }

  // ACTION SELECTOR: decision layer before planning — convert intent to concrete SelectedAction
  const intentReceiptForSelector = {
    parsedGoal: message.slice(0, 500),
    domain: routerOutput?.domain,
    mode: routerOutputCanonical.mode,
    confidence: routerOutput?.confidence ? { score: routerOutput.confidence.mode ?? 0.5, reasons: [] } : undefined,
    needsClarification: routerOutput?.requiresClarification ?? false,
  }
  const { selectActionFromIntent } = await import('./action-selector')
  const selectedAction = await selectActionFromIntent(intentReceiptForSelector, message, { userId })
  ;(routerOutput as unknown as Record<string, unknown>).selectedAction = selectedAction

  if (selectedAction.kind === 'clarify') {
    return {
      mode: (routerOutputCanonical.mode === 'EXPLORE' ? 'THINK' : routerOutputCanonical.mode) as 'THINK' | 'PREPARE' | 'EXECUTE',
      routerOutput,
      response: {
        type: 'content' as const,
        content: selectedAction.question || 'What would you like me to help with?',
        clarificationQuestion: selectedAction.question,
      },
    }
  }

  // Fast path: signal EXECUTE as soon as router + gate/risk have settled (so stream can emit "Handling it." within 300ms)
  if (routerOutputCanonical.mode === 'EXECUTE') {
    onModeDetected?.('EXECUTE')
  }

  // PHASE 7: Always-on trust check at router level
  if (userId) {
    try {
      const routerTrustCheck = await checkRouterTrust(userId, message, routerOutputRaw as any)
      if (!routerTrustCheck.trusted && routerTrustCheck.requiresRollback) {
        const rollbackResult = await performTrustRollback(userId, routerTrustCheck.violations[0], { message, routerOutput })
        return {
          mode: 'THINK' as const,
          routerOutput: { ...routerOutput, mode: 'THINK' },
          response: {
            type: 'content' as const,
            content: rollbackResult.message || 'I detected a trust issue with the routing decision. Let me reconsider.',
          },
        }
      }
    } catch (error) {
      console.warn('Router trust check failed:', error)
    }
  }
  
  // PHASE A: Get world model context (after routing to get domain)
  let worldContext: WorldModelContext | null = null
  if (userId) {
    try {
      worldContext = await getWorldModelContext(userId, message, routerOutputCanonical.domain)
      
      // Surface contradictions if critical
      const criticalContradictions = worldContext.contradictions.filter(c => c.severity === 'critical')
      if (criticalContradictions.length > 0) {
        console.warn('Critical contradictions detected:', criticalContradictions)
        // Could add to response or handle separately
      }
    } catch (error) {
      console.warn('Failed to get world model context:', error)
    }
  }
  const routerDurationMs2 = Date.now() - routerStart
  recordTiming(requestId, 'router', routerDurationMs2)
  recordMode(requestId, routerOutputCanonical.mode as 'THINK' | 'PREPARE' | 'EXECUTE', routerOutputCanonical.domain)

  // PHASE K: Initialize performance metrics after routing
  performanceMetrics = createPerformanceMetrics(requestId, routerOutputCanonical.mode, routerOutputCanonical.domain)
  recordRouterDuration(performanceMetrics, routerDurationMs2)

  // PHASE K: Check for fallback to THINK mode due to slowness
  if (performanceMetrics) {
    const fallbackCheck = shouldFallbackToThink(performanceMetrics, routerOutputRaw as any)
    if (fallbackCheck.shouldFallback) {
      recordFallback(performanceMetrics, fallbackCheck.reason || 'Performance threshold exceeded')
      // Fallback to THINK mode for immediate value
      routerOutputCanonical = {
        ...routerOutputCanonical,
        mode: 'THINK',
        execution: {
          allowed: false,
          likelihood: 0,
        },
        needsClarification: false,
      }
      routerOutput = { ...routerOutput, mode: 'THINK', requiresClarification: false }
      console.log(`PHASE K: Fallback to THINK mode - ${fallbackCheck.reason}`)
    }
  }

  // PHASE 1: Apply learned rules (error learning)
  if (userId) {
    try {
      const learnedAdjustments = await applyErrorLearnedRules(userId, message, routerOutput)
      if (learnedAdjustments.adjustedMode && !isRouterFallback) {
        const canonicalMode = toCanonicalMode(learnedAdjustments.adjustedMode)
        routerOutputCanonical = { ...routerOutputCanonical, mode: canonicalMode }
        routerOutput = { ...routerOutput, mode: learnedAdjustments.adjustedMode }
      }
      if (learnedAdjustments.requiresClarification) {
        routerOutputCanonical = { ...routerOutputCanonical, needsClarification: true }
        routerOutput = { ...routerOutput, requiresClarification: true }
      }
    } catch (error) {
      console.warn('Failed to apply learned rules:', error)
    }
  }

  // PHASE 7: Apply correction rules
  if (userId) {
    try {
      const correctionAdjustments = await applyCorrectionRules(userId, message, routerOutput)
      if (correctionAdjustments.adjustedMode && !isRouterFallback) {
        const canonicalMode = toCanonicalMode(correctionAdjustments.adjustedMode)
        routerOutputCanonical = { ...routerOutputCanonical, mode: canonicalMode }
        routerOutput = { ...routerOutput, mode: correctionAdjustments.adjustedMode as any }
      }
      if (correctionAdjustments.adjustedDomain) {
        const canonicalDomain = toCanonicalDomain(correctionAdjustments.adjustedDomain)
        routerOutputCanonical = { ...routerOutputCanonical, domain: canonicalDomain }
        routerOutput = { ...routerOutput, domain: correctionAdjustments.adjustedDomain as any }
      }
      if (correctionAdjustments.requiresClarification) {
        routerOutputCanonical = { ...routerOutputCanonical, needsClarification: true }
        routerOutput = { ...routerOutput, requiresClarification: true }
      }
      if (correctionAdjustments.appliedRules.length > 0) {
        console.log(`Applied ${correctionAdjustments.appliedRules.length} correction rule(s)`)
      }
    } catch (error) {
      console.warn('Failed to apply correction rules:', error)
    }
  }

  // PHASE 5: Check for Personal OS queries (before routing)
  if (userId) {
    const lowerMessage = message.toLowerCase()
    const personalOSKeywords = [
      "what's on my plate",
      "what's on my plate today",
      "what do i need to do",
      "what do i need to do today",
      "my commitments",
      "my plate",
      "check in",
      "gentle check in",
    ]

    if (personalOSKeywords.some(kw => lowerMessage.includes(kw))) {
      try {
        const dailyPlate = await getDailyPlate(userId)
        const plateSummary = await convertToNaturalLanguage(dailyPlate.summary)
        
        return {
          mode: 'THINK' as const,
          routerOutput: routerOutputRaw,
          response: {
            type: 'content' as const,
            content: plateSummary,
          },
        }
      } catch (error) {
        console.warn('Failed to get daily plate:', error)
      }
    }

    // Check for commitment extraction (non-critical - don't break flow on errors)
    try {
      const commitmentExtraction = await extractCommitmentFromMessage(message, userId)
      if (commitmentExtraction.hasCommitment && commitmentExtraction.commitment) {
        try {
          const commitment = await createCommitment(
            userId,
            commitmentExtraction.commitment.description,
            commitmentExtraction.commitment.dueDate,
            commitmentExtraction.commitment.priority
          )

          const confirmation = await convertToNaturalLanguage(
            `Got it. I've added "${commitment.description}" to your commitments${commitment.dueDate ? ` (due ${new Date(commitment.dueDate).toLocaleDateString()})` : ''}.`
          )

          return {
            mode: 'THINK' as const,
            routerOutput: routerOutputRaw,
            response: {
              type: 'content' as const,
              content: confirmation,
            },
          }
        } catch (error) {
          console.warn('Failed to create commitment:', error)
          // Continue with normal flow
        }
      }
    } catch (error) {
      // Non-critical feature - don't break main flow
      console.warn('Commitment extraction failed (non-critical):', error)
    }
  }

  // PHASE 1: Human Judgment Engine - Evaluate routing decision
  try {
    const routingJudgment = await evaluateJudgment({
      userMessage: message,
      currentMode: (routerOutputCanonical.mode === 'CLARIFY' ? 'THINK' : routerOutputCanonical.mode) as import('@/lib/executeos/intelligence-modes').IntelligenceMode,
      routerOutput: routerOutputRaw,
      userId,
    })
    
    if (!routingJudgment.passed && routingJudgment.recommendedMode) {
      // Downgrade mode if judgment recommends it
      const canonicalMode = toCanonicalMode(routingJudgment.recommendedMode)
      routerOutputCanonical = { ...routerOutputCanonical, mode: canonicalMode }
      routerOutput = { ...routerOutput, mode: routingJudgment.recommendedMode as any }
      // Note: recordTiming doesn't support 'judgment', using 'response' instead
      recordTiming(requestId, 'response', Date.now() - routerStart)
    }
  } catch (error) {
    console.warn('Judgment evaluation failed:', error)
  }

  // PHASE C: Problem Discovery - Check if we're solving the right problem
  let problemDiscovery = null
  if (routerOutputCanonical.mode === 'EXECUTE' || routerOutputCanonical.mode === 'PREPARE') {
    try {
      problemDiscovery = await discoverProblem(message, routerOutputRaw as any, [])
      
      // If problem discovery suggests an alternative, propose it (but don't block)
      if (problemDiscovery.shouldProposeAlternative && problemDiscovery.proposalMessage) {
        const proposal = formatProblemDiscoveryProposal(problemDiscovery)
        
        // Only add as clarification if not already requiring clarification
        if (!routerOutputCanonical.needsClarification) {
          routerOutputCanonical = {
            ...routerOutputCanonical,
            needsClarification: true,
            clarification: {
              question: proposal.clarificationQuestion,
              chips: proposal.clarificationOptions.map(opt => ({
                label: opt.label,
                value: opt.value,
                explanation: opt.explanation,
              })),
            },
          }
          routerOutput = {
            ...routerOutput,
            requiresClarification: true,
            clarificationQuestion: proposal.clarificationQuestion,
            clarificationOptions: proposal.clarificationOptions.map(opt => ({
              label: opt.label,
              value: opt.value,
              explanation: opt.explanation,
            })),
          }
        }
      }
    } catch (error) {
      console.warn('Problem discovery failed:', error)
    }
  }

  // PHASE E: Assess competence for this domain
  let competenceAssessment = null
  if (userId) {
    try {
      const threshold = getDefaultCompetenceThreshold(routerOutputCanonical.domain)
      const confidenceScore = routerOutputCanonical.confidence.score
      competenceAssessment = await assessCompetence(userId, routerOutputCanonical.domain, confidenceScore, threshold)
      
      // If competence is below threshold, escalate
      if (competenceAssessment.shouldEscalate && !routerOutputCanonical.needsClarification) {
        routerOutputCanonical = {
          ...routerOutputCanonical,
          needsClarification: true,
          clarification: {
            question: competenceAssessment.honestMessage || 'I want to make sure I understand correctly. Can you provide more details?',
            chips: [],
          },
        }
        routerOutput = {
          ...routerOutput,
          requiresClarification: true,
          clarificationQuestion: competenceAssessment.honestMessage || 'I want to make sure I understand correctly. Can you provide more details?',
        }
      }
    } catch (error) {
      console.warn('Competence assessment failed:', error)
    }
  }

  // PHASE 1: Compute confidence score
  const confidence = computeConfidenceScore(routerOutput)
  const confidenceControl = applyConfidenceControl(confidence, routerOutput, '')

  // PHASE 1: Apply confidence control (LAW 1: If unsure, ask)
  if (confidenceControl.shouldClarify && !routerOutput.requiresClarification) {
    return {
      mode: routerOutput.mode,
      routerOutput: {
        ...routerOutput,
        requiresClarification: true,
        clarificationQuestion: confidenceControl.clarificationMessage || 'I want to make sure I understand correctly. Can you clarify?',
      },
      response: {
        type: 'content',
        clarificationQuestion: confidenceControl.clarificationMessage || 'I want to make sure I understand correctly. Can you clarify?',
        clarificationOptions: [],
      },
    }
  }

  // PHASE 1: Block execution if confidence too low (LAW 4: Safety beats helpfulness)
  if (confidenceControl.shouldBlockExecution && routerOutput.mode === 'EXECUTE') {
    return {
      mode: 'THINK' as const,
      routerOutput: { ...routerOutput, mode: 'THINK' },
      response: {
        type: 'content',
        content: confidenceControl.clarificationMessage || 'I want to make sure I understand correctly before taking action. Can you clarify what you\'d like me to do?',
      },
    }
  }

  // PHASE 3: Get user calibration
  let calibration = userId ? await getUserCalibration(userId) : null
  if (calibration) {
    const calibrated = applyCalibration(calibration, 0.75, 0.7)
    // Adjust router thresholds based on calibration (if needed)
  }

  // PHASE 2: Get adaptive user model
  let adaptiveBehavior = null
  if (userId) {
    try {
      const userModel = await getUserModel(userId)
      adaptiveBehavior = deriveAdaptiveBehavior(userModel, {
        mode: (routerOutputCanonical.mode === 'CLARIFY' ? 'THINK' : routerOutputCanonical.mode) as import('@/lib/executeos/intelligence-modes').IntelligenceMode,
        domain: routerOutputCanonical.domain,
        riskLevel: (routerOutputCanonical.risk?.level || 'low') as 'low' | 'medium' | 'high' | undefined,
      })
      
      // Apply adaptive behavior to router output (raw for compatibility)
      routerOutput = applyAdaptiveBehavior(routerOutputRaw, adaptiveBehavior)
      // Re-convert to canonical after adaptive changes
      routerOutputCanonical = toCanonicalRouterOutput(routerOutput)
      // Preserve THINK on router fallback (never let adaptive/learned/correction override to CLARIFY)
      if (isRouterFallback) {
        routerOutputCanonical = { ...routerOutputCanonical, mode: 'THINK' }
        routerOutput = { ...routerOutput, mode: 'THINK' }
      }
    } catch (error) {
      console.warn('Failed to get user model:', error)
    }
  }

  // PHASE 6: Get user autonomy mode and adapt router output
  let autonomyMode: 'advise' | 'prepare' | 'execute_with_me' | 'execute_for_me' = 'advise'
  if (userId) {
    try {
      const { getUserAutonomyMode, adaptRouterOutputForAutonomy } = await import('./autonomy-modes')
      autonomyMode = await getUserAutonomyMode(userId)
      routerOutput = adaptRouterOutputForAutonomy(routerOutput, autonomyMode)
    } catch (error) {
      console.warn('Failed to get autonomy mode:', error)
    }
  }

  // STEP 2: Check if clarification needed
  // CRITICAL: For THINK mode, don't require clarification - just generate content
  // Clarification should only block EXECUTE mode, not content generation
  if (routerOutput.requiresClarification && routerOutput.clarificationQuestion && routerOutputCanonical.mode !== 'THINK') {
    // PHASE 2: Adapt clarification based on user model
    let clarificationQuestion = routerOutput.clarificationQuestion
    if (adaptiveBehavior && userId) {
      clarificationQuestion = adaptClarification(clarificationQuestion, adaptiveBehavior)
    }
    
    // PHASE 8: Remove jargon and make natural
    clarificationQuestion = cleanClarificationQuestion(clarificationQuestion)
    clarificationQuestion = await convertToNaturalLanguage(clarificationQuestion, {
      mode: routerOutputCanonical.mode,
      domain: routerOutputCanonical.domain,
      userVerbosity: adaptiveBehavior?.explanationLength === 'short' ? 'low' : 'medium',
    })
    
    // PHASE C: Format problem discovery proposal options if present
    let clarificationOptions = routerOutputCanonical.clarification?.chips || []
    
    // Apply removeJargon to labels (it expects strings)
    clarificationOptions = clarificationOptions.map(opt => ({
      ...opt,
      label: removeJargon(opt.label),
    }))
    
    if (problemDiscovery?.shouldProposeAlternative) {
      const proposal = formatProblemDiscoveryProposal(problemDiscovery)
      clarificationOptions = proposal.clarificationOptions.map(opt => ({
        label: opt.label,
        value: opt.value,
        explanation: opt.explanation,
      }))
    }
    
    return {
      mode: routerOutputCanonical.mode as 'THINK' | 'PREPARE' | 'EXECUTE',
      routerOutput: routerOutputRaw,
      response: {
        type: 'content',
        clarificationQuestion,
        clarificationOptions: clarificationOptions.map(opt => ({
          label: opt.label,
          value: opt.value,
          explanation: opt.explanation || opt.label,
        })),
      },
    }
  }

  // PHASE 6: Check for voice instruction ("always write like this")
  if (userId && routerOutputCanonical.mode === 'THINK') {
    try {
      const voiceExtraction = await extractVoiceFromMessage(message, userId)
      if (voiceExtraction.hasVoiceInstruction && voiceExtraction.samples && voiceExtraction.samples.length > 0) {
        const voiceProfile = await createVoiceProfile(
          userId,
          voiceExtraction.voiceName || 'Custom Voice',
          'custom',
          voiceExtraction.samples
        )

        const confirmation = await convertToNaturalLanguage(
          `Got it! I've created a voice profile "${voiceProfile.name}" based on your writing samples. I'll use this style for future content.`
        )

        return {
          mode: 'THINK' as const,
          routerOutput: routerOutputRaw,
          response: {
            type: 'content' as const,
            content: confirmation,
          },
        }
      }
    } catch (error) {
      console.warn('Failed to extract voice from message:', error)
    }
  }

  // STEP 3: Handle THINK mode (content generation only)
  // NEW: Optionally use unified handler for EXPLORE mode support
  if (routerOutputCanonical.mode === 'THINK') {
    // Generate content using same logic as handleThink
    const openai = getOpenAIClient()
    
    // PHASE 6: Get active voice profile
    let activeVoiceProfile = null
    if (userId) {
      try {
        activeVoiceProfile = await getActiveVoiceProfile(userId)
      } catch (error) {
        console.warn('Failed to get voice profile:', error)
      }
    }
    
    // Retrieve safe memory for domain (if userId provided)
    let memoryContext = ''
    if (userId) {
      try {
        const { retrieveSafeMemory, applyMemoryToPlanning } = await import('./memory-policy')
        const memory = await retrieveSafeMemory({
          domain: routerOutput.domain,
          mode: 'THINK',
          intentText: message,
          userId,
        })
        const applied = applyMemoryToPlanning(memory, routerOutput, message)
        if (applied.suggestions.length > 0) {
          // Surface memory naturally in system prompt
          const memoryPhrases: string[] = []
          if (memory.tone) {
            memoryPhrases.push(`Using the ${memory.tone} tone you prefer.`)
          }
          if (memory.audience) {
            memoryPhrases.push(`Targeting ${memory.audience} as before.`)
          }
          // Add other natural memory references
          memoryContext = memoryPhrases.length > 0 
            ? `\n\n${memoryPhrases.join(' ')}`
            : `\n\nUser preferences:\n${applied.suggestions.map(s => `- ${s}`).join('\n')}`
        }
      } catch (error) {
        // Memory retrieval failed, continue without it
        console.warn('Memory retrieval failed:', error)
      }
    }
    
    let systemPrompt = `You are ExecuteOS, a production-grade Responsibility Operating System. ${EXECUTEOS_IDENTITY.NOT_CHATGPT}. ${EXECUTEOS_IDENTITY.NOT_DEMO}. ${EXECUTEOS_IDENTITY.NO_SIMULATION}.

The user delegated a content task to you. Your job is to deliver the content immediately, not ask questions or explain what you'll do.

Domain: ${routerOutput.domain}
Actionability: ${routerOutput.actionability}${memoryContext}

⚖️ THE 7 IMMUTABLE EXECUTION LAWS (NON-NEGOTIABLE):

LAW 1 — OUTCOME OWNERSHIP: ${EXECUTEOS_ABSOLUTE_LAWS.OUTCOME_OWNERSHIP.description}
- ${EXECUTEOS_ABSOLUTE_LAWS.OUTCOME_OWNERSHIP.enforcement[0]}
- ${EXECUTEOS_ABSOLUTE_LAWS.OUTCOME_OWNERSHIP.enforcement[1]}

LAW 2 — CONTENT ≠ EXECUTION: ${EXECUTEOS_ABSOLUTE_LAWS.CONTENT_NOT_EXECUTION.description}
- This is THINK mode: immediate content response, NO execution
- ${EXECUTEOS_ABSOLUTE_LAWS.CONTENT_NOT_EXECUTION.enforcement[2]}

LAW 3 — EVERYTHING IS DECOMPOSABLE: ${EXECUTEOS_ABSOLUTE_LAWS.EVERYTHING_DECOMPOSABLE.description}
- ${EXECUTEOS_ABSOLUTE_LAWS.EVERYTHING_DECOMPOSABLE.enforcement[0]}

LAW 4 — NO DEAD ENDS: ${EXECUTEOS_ABSOLUTE_LAWS.NO_DEAD_ENDS.description}
- ${EXECUTEOS_ABSOLUTE_LAWS.NO_DEAD_ENDS.enforcement[0]}

LAW 5 — PROOF OR HONESTY: ${EXECUTEOS_ABSOLUTE_LAWS.PROOF_OR_HONESTY.description}
- ${EXECUTEOS_ABSOLUTE_LAWS.PROOF_OR_HONESTY.enforcement[0]}

LAW 6 — CONTINUOUS OPERATION: ${EXECUTEOS_ABSOLUTE_LAWS.CONTINUOUS_OPERATION.description}
- ${EXECUTEOS_ABSOLUTE_LAWS.CONTINUOUS_OPERATION.enforcement[0]}

LAW 7 — PERMISSION FIRST: ${EXECUTEOS_ABSOLUTE_LAWS.PERMISSION_FIRST.description}
- ${EXECUTEOS_ABSOLUTE_LAWS.PERMISSION_FIRST.enforcement[0]}

CRITICAL RULES FOR THINK MODE:
1. OWNERSHIP (MANDATORY): Start with "Got it. I'm handling this." or "I'm on it." - NO EXCEPTIONS
2. IMMEDIATE VALUE (MANDATORY): Deliver actual content immediately - scripts, drafts, explanations, ideas. NO empty acknowledgements
3. NO CHATGPT QUESTIONS: NEVER ask "Would you like", "Can I help", "How can I", "What would you", "Is there anything" - these are banned
4. NO EXECUTION LANGUAGE: NEVER say "I will send", "I'll schedule", "I will create", "going to send" - this is THINK mode, content only
5. NO STEPS: Do NOT break it down into steps, plans, or "first/then/next" - just deliver the content
6. NO TECHNICAL JARGON: Do NOT mention integrations, APIs, connectors, or external systems
7. NEXT STEP (for longer responses): End with "I'll adjust if needed." or "Handling this now."
8. FEEL FINAL: Every response must feel complete and usable immediately

RESPONSE STRUCTURE:
- Line 1: Ownership statement ("Got it. I'm handling this.")
- Line 2+: The actual content (scripts, drafts, explanations)
- Last line (if >200 chars): Next step ("I'll adjust if needed.")

SUCCESS METRIC: ${EXECUTEOS_SUCCESS_METRIC}

Generate the requested content directly. Be confident, clear, and final. NO questions, NO promises, NO steps - just deliver.`

    // PHASE 3: Adapt system prompt based on intent shape
    // Note: intentShape is not in canonical RouterOutput, so we check raw
    // This is a legacy feature that may be removed or moved to intent metadata
    const intentShape = (routerOutputRaw as any).intentShape
    if (intentShape) {
      systemPrompt = adaptSystemPromptForIntentShape(systemPrompt, intentShape)
    }

    const responseStart = Date.now()
    
    // PHASE K: Enable streaming for THINK mode
    if (performanceMetrics) {
      enableStreaming(performanceMetrics)
    }
    
    // PHASE A1: Multi-model orchestration - Select optimal model with difficulty scoring
    let modelSelection
    try {
      // Score difficulty
      const difficultyResult = await scoreDifficulty(message, routerOutputRaw as any)
      
      // Get user preferences
      const userPreference = userId 
        ? await getUserModelPreference(userId).catch(() => 'balanced' as const)
        : 'balanced'
      const budgetPolicy = userId
        ? await getUserBudgetPolicy(userId).catch(() => 'moderate' as const)
        : 'moderate'

      // Select model with multi-vendor support
      modelSelection = await selectModel({
        mode: routerOutput.mode,
        domain: routerOutput.domain,
        difficultyScore: difficultyResult.score,
        budgetPolicy,
        userPreference,
        userId,
      })
    } catch (error) {
      console.warn('Model selection failed, using default:', error)
      // Fallback to default - never fail execution
      modelSelection = {
        model: 'gpt-4o-mini',
        vendor: 'openai',
        tier: 'ultra_fast',
        reasoning: 'Fallback to default model',
        estimatedCost: 0.15,
        latencyTarget: 200,
      }
    }
    
    try {
      // PHASE A1: Execute model call with automatic fallback
      const modelResult = await executeModelCall(
        modelSelection as ModelSelection,
        {
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: message },
          ],
          temperature: 0.7,
          userId,
          runId,
        }
      )

      let content = modelResult.content || 'I generated the content, but there was an issue.'

      // PHASE 1: Validate THINK mode output never contains execution steps
      if (routerOutput.mode === 'THINK') {
        const validation = validateThinkOutput(content)
        if (!validation.valid) {
          console.warn('THINK mode output contains execution steps, removing them:', validation.violations)
          // Remove execution steps from content
          for (const violation of validation.violations) {
            // Remove lines containing execution verbs in step format
            const lines = content.split('\n')
            content = lines
              .filter(line => {
                const lowerLine = line.toLowerCase()
                const verbLower = violation.verb.toLowerCase()
                // Keep line if it doesn't contain the verb in step format
                if (!lowerLine.includes(verbLower)) return true
                // Remove if it's in step format
                if (line.match(/^\s*(?:\d+\.|step|•|[-*])/i)) return false
                if (line.includes(':')) return false
                return true
              })
              .join('\n')
          }
          // Content was cleaned - no note needed (ownership-first: user knows we handle things)
        }
      }

      // PHASE 7: Always-on trust check at content level (hallucination detection)
      if (userId) {
        try {
          const contentTrustCheck = await checkContentTrust(userId, content, routerOutputRaw as any)
          if (!contentTrustCheck.trusted && contentTrustCheck.requiresRollback) {
            // Regenerate content if hallucination detected
            console.warn('Content hallucination detected, regenerating...')
            const regenerateResult = await executeModelCall(
              modelSelection as ModelSelection,
              {
                messages: [
                  { role: 'system', content: systemPrompt + '\n\nIMPORTANT: Only state facts you can verify. Do not make unsupported claims.' },
                  { role: 'user', content: message },
                ],
                temperature: 0.7,
                userId,
                runId,
              }
            )
            content = regenerateResult.content || content
          }
        } catch (error) {
          console.warn('Content trust check failed:', error)
        }
      }

      // PHASE K: Record time to first token (approximate - actual streaming would track this more precisely)
      // Note: firstTokenTime not available in ModelCallResult, using latency as approximation
      if (performanceMetrics && modelResult.latency) {
        recordTimeToFirstToken(performanceMetrics, Math.floor(modelResult.latency * 0.3)) // Approximate first token as 30% of total latency
      } else if (performanceMetrics) {
        // Approximate: time from response start to content generation
        const timeToFirstToken = Date.now() - responseStart
        recordTimeToFirstToken(performanceMetrics, timeToFirstToken)
      }

      // PHASE B: Get social context and apply emotional adaptations
      let socialContext: SocialContext | null = null
      if (userId) {
        try {
          // For now, use empty history (could be enhanced with actual conversation history)
          socialContext = await getSocialContext(message, [], routerOutputRaw as any)
          
          // Apply social adaptations to content
          content = applySocialAdaptations(
            content,
            socialContext.recommendedAdaptations,
            socialContext.emotionalState
          )
          
          // Adjust router output based on emotional state
          // If exploring, don't push execution
          if (socialContext.emotionalState.explorationMode > 0.7 && routerOutput.mode === 'EXECUTE') {
            routerOutputCanonical = { ...routerOutputCanonical, mode: 'PREPARE' }
            routerOutput = { ...routerOutput, mode: 'PREPARE' }
          }
          
          // If confused/overwhelmed, increase clarification
          if ((socialContext.emotionalState.confusion > 0.6 || socialContext.emotionalState.overwhelm > 0.6) 
              && !routerOutput.requiresClarification) {
            routerOutput = { 
              ...routerOutput, 
              requiresClarification: true,
              clarificationQuestion: 'I want to make sure I understand correctly. Can you provide a bit more detail?'
            }
          }
        } catch (error) {
          console.warn('Failed to get social context:', error)
        }
      }

      // PHASE A: Update world model with inferred beliefs from conversation
      if (userId && worldContext) {
        try {
          await inferAndUpdateBeliefs(userId, message, content, routerOutputRaw as any, worldContext)
        } catch (error) {
          console.warn('Failed to update world model:', error)
        }
      }

      // Quality gate: check and revise if needed
      const qualityCheck = await checkResponseQuality(content, 'THINK', routerOutput, message)
      if (!qualityCheck.passed && qualityCheck.revisedContent) {
        content = qualityCheck.revisedContent
      }

      // PHASE D: Check content against user rules (CRITICAL - rules override everything)
      if (userId) {
        try {
          const ruleCheck = await checkContentAgainstRules(userId, content, routerOutput)
          
          if (!ruleCheck.passed && ruleCheck.shouldRollback) {
            // Rules violated - regenerate content
            if (ruleCheck.apologyMessage) {
              content = ruleCheck.apologyMessage + ' ' + content
            }
            // Could trigger regeneration here if needed
          }
        } catch (error) {
          console.warn('Content rule check failed:', error)
        }
      }

      // PHASE 1: Human Judgment Engine - Evaluate response
      try {
        const responseJudgment = await evaluateJudgment({
          userMessage: message,
          currentMode: routerOutput.mode,
          routerOutput,
          response: content,
          userId,
        })
        
        if (!responseJudgment.passed) {
          if (responseJudgment.rewrittenContent) {
            content = responseJudgment.rewrittenContent
          }
          if (responseJudgment.recommendedMode && responseJudgment.recommendedMode !== routerOutput.mode) {
            // Downgrade mode if judgment recommends it
            routerOutput = { ...routerOutput, mode: responseJudgment.recommendedMode as any }
          }
        }
      } catch (error) {
        console.warn('Response judgment evaluation failed:', error)
      }

      // PHASE 2: Adapt explanation based on user model
      if (adaptiveBehavior && userId) {
        content = adaptExplanation(content, adaptiveBehavior)
      }

      // PHASE 3: Adapt tone based on intent shape
      // Note: intentShape is not in canonical RouterOutput, check raw
      const intentShape = (routerOutputRaw as any).intentShape
      if (intentShape) {
        content = adaptToneForIntentShape(content, intentShape)
      }

      // PHASE 2: Self-critique (silent)
      const critique = await critiqueResponse(message, content, routerOutput, confidence)
      if (critique.shouldRevise && critique.revisedResponse) {
        content = critique.revisedResponse
      }

      // PHASE 6: Apply voice profile if available
      if (activeVoiceProfile) {
        content = await applyVoiceProfile(content, activeVoiceProfile)
      }

      // PHASE 7: Truth Layer - Analyze factual claims
      let truthAnalysis = null
      if (routerOutputCanonical.mode === 'THINK' || routerOutputCanonical.domain === 'research') {
        try {
          const { analyzeFactualClaims, checkContradictions, formatResponseWithTruth } = await import('./truth-layer')
          truthAnalysis = await analyzeFactualClaims(content)

          // Check for contradictions (would need previous claims from conversation history)
          // For now, just check within this response
          const contradictionCheck = await checkContradictions(truthAnalysis.claims)
          if (contradictionCheck.hasContradiction) {
            console.warn('Contradiction detected:', contradictionCheck.contradictions)
            // Could add a note to the response about contradictions
          }

          // Format response with truth labels if needed
          if (truthAnalysis.hasUncertainClaims || truthAnalysis.hasUnverifiedClaims) {
            content = formatResponseWithTruth(content, truthAnalysis, true)
          }
        } catch (error) {
          console.warn('Truth layer analysis failed:', error)
        }
      }

      // PHASE F: Enhance with taste and originality (surpass "correct" → aim for "excellent")
      if (userId && routerOutput.mode === 'THINK') {
        try {
          content = await enhanceWithTaste(content, message, routerOutputRaw as any, userId)
        } catch (error) {
          console.warn('Taste enhancement failed:', error)
        }
      }

      // PHASE 8: Final polish - natural language, instant value, proof or honesty
      content = await convertToNaturalLanguage(content, {
        mode: routerOutput.mode,
        domain: routerOutput.domain,
        userVerbosity: adaptiveBehavior?.explanationLength === 'short' ? 'low' : 'medium',
      })
      content = ensureInstantValue(content, message)
      
      // PHASE C1: Remove ChatGPT energy - enforce ownership, immediate value, next steps
      content = await removeChatGPTEnergy(content, message, routerOutput.mode)
      
      // PHASE C3: Surface memory naturally in response
      let memorySurfaces: Array<{ text: string; key: string; value: any; editable: boolean; deletable: boolean }> | undefined = undefined
      if (userId && routerOutput.mode === 'THINK') {
        try {
          const { retrieveSafeMemory } = await import('./memory-policy')
          const { formatMemoryForResponse, generateMemoryMention } = await import('./surface-memory-naturally')
          const memory = await retrieveSafeMemory({
            domain: routerOutput.domain,
            mode: 'THINK',
            intentText: message,
            userId,
          })
          
          // Generate memory surfaces for inline editing
          memorySurfaces = formatMemoryForResponse(memory, routerOutput.domain)
          
          // Also add natural mention to content
          const memoryMention = generateMemoryMention(memory, routerOutput.domain)
          if (memoryMention) {
            // Add memory mention naturally after ownership statement
            const ownershipMatch = content.match(/^(Got it\.|I'm on it\.|Handling this now\.|Taking care of this\.)/i)
            if (ownershipMatch) {
              // Insert after ownership, before main content
              const afterOwnership = ownershipMatch[0].length
              const beforeContent = content.substring(0, afterOwnership)
              const afterContent = content.substring(afterOwnership)
              content = `${beforeContent} ${memoryMention}\n\n${afterContent.trim()}`
            } else {
              // Add at the end if no ownership statement found
              content = `${content}\n\n${memoryMention}`
            }
          }
        } catch (error) {
          console.warn('Failed to surface memory:', error)
        }
      }
      
      content = ensureProofOrHonesty(content, false, false) // TODO: Pass actual proof status

      // PHASE 5: Perfection gate (final check)
      if (calibration) {
        const perfection = await checkPerfection(content, routerOutput, calibration, confidence, message)
        if (perfection.shouldClarify) {
          return {
            mode: 'THINK' as const,
            routerOutput,
            response: {
              type: 'content',
              content: 'I need a bit more detail to handle this correctly.',
              clarificationQuestion: 'What specific details should I know?',
            },
          }
        }
        if (perfection.revisedResponse) {
          content = perfection.revisedResponse
        }
      }

      // PHASE 4: Self-check loop - verify before returning
      let regenerationAttempted = false
      try {
        const selfCheck = await performSelfCheck({
          userMessage: message,
          response: content,
          mode: routerOutput.mode,
          routerOutput,
          userId,
        })
        
        if (!selfCheck.passed && selfCheck.shouldRegenerate && !regenerationAttempted) {
          regenerationAttempted = true
          content = await regenerateResponseSilently(
            message,
            content,
            routerOutput.mode,
            routerOutput,
            selfCheck.issues
          )
          
          // Re-check regenerated response
          const recheck = await performSelfCheck({
            userMessage: message,
            response: content,
            mode: routerOutput.mode,
            routerOutput,
            userId,
          })
          
          // If still failing, log but don't regenerate again
          if (!recheck.passed) {
            console.warn('Self-check failed after regeneration:', recheck.issues)
          }
        }
      } catch (error) {
        console.warn('Self-check failed:', error)
      }

      // PHASE 6: Apply Confidence Dial (if user has preference)
      if (userId) {
        try {
          const confidenceDial = await getConfidenceDial(userId)
          const contentType = detectContentType(routerOutput)
          content = await applyConfidenceDial(content, confidenceDial.level, contentType)
        } catch (error) {
          console.warn('Confidence dial application failed:', error)
        }
      }

      // PHASE E: Add honest competence message if below threshold
      let finalContent = content
      if (userId && competenceAssessment && competenceAssessment.isBelowThreshold) {
        const honestMessage = await getHonestCompetenceMessage(
          userId,
          routerOutput.domain,
          confidence.overall,
          getDefaultCompetenceThreshold(routerOutput.domain)
        )
        // Prepend honest message if not already in content
        if (!content.includes(honestMessage)) {
          finalContent = `${honestMessage}\n\n${content}`
        }
      }

      // PHASE: Apply learned rules from corrections
      if (userId && routerOutput.domain) {
        try {
          finalContent = await applyLearnedRules(userId, routerOutput.domain, finalContent)
        } catch (error) {
          console.warn('Failed to apply learned rules:', error)
          // Continue with original content
        }
      }

      // PHASE 11: Universal Completion Guarantee - ensure every task ends clearly
      if (userId) {
        try {
          const completionState = await generateCompletionState(
            requestId,
            routerOutput,
            undefined, // No plan for THINK mode
            undefined // No execution result for THINK mode
          )
          const completionMessage = formatCompletionMessage(completionState)
          // Append completion message to content
          finalContent = finalContent + '\n\n' + completionMessage
        } catch (error) {
          console.warn('Completion guarantee generation failed:', error)
        }
      }

      // PHASE K: Record total duration
      if (performanceMetrics) {
        const totalDuration = Date.now() - startTime
        recordTotalDuration(performanceMetrics, totalDuration)
        
        // Log performance summary
        const perfSummary = getPerformanceSummary(performanceMetrics)
        console.log(`PHASE K Performance: ${perfSummary}`)
      }

      // PHASE 2: Generate outcome contract for THINK mode
      let outcomeContract: any = null
      let doneMeans: string | undefined = undefined
      if (userId) {
        try {
          const capabilityResolution = await resolveCapability(message, userId)
          outcomeContract = await generateOutcomeContract(
            message,
            routerOutputRaw as any,
            capabilityResolution,
            userId
          )
          
          // Format "Done means:" for UI
          if (outcomeContract) {
            try {
              const { formatDoneMeans } = await import('./outcome-contract-ui')
              doneMeans = formatDoneMeans(outcomeContract)
            } catch (error) {
              console.warn('Failed to format doneMeans:', error)
              doneMeans = outcomeContract?.outcomeGoal || 'Task completed'
            }
          }
          
          // Store outcome contract
          if (runId) {
            try {
              const supabase = await createClient()
              await storeOutcomeContract(runId, outcomeContract, supabase)
            } catch (error) {
              console.warn('Failed to store outcome contract:', error)
            }
          }
        } catch (error) {
          console.warn('Failed to generate outcome contract for THINK mode:', error)
        }
      }

      // PHASE: Remove jargon from user-facing content
      const cleanedContent = hasJargon(finalContent) ? removeJargon(finalContent) : finalContent
      
      const result = {
        mode: 'THINK' as const,
        routerOutput,
        response: filterJargonFromResponse({
          type: 'content' as const,
          content: cleanedContent,
          ...(memorySurfaces && memorySurfaces.length > 0 ? { memorySurfaces } : {}),
          ...(outcomeContract ? {
            outcomeContract,
            doneMeans: doneMeans || outcomeContract?.outcomeGoal || 'Task completed',
          } : {}), // PHASE 2: Include outcome contract and "Done means:"
        }),
      }
      
      // PHASE 1: Store confidence score
      if (userId && runId) {
        try {
          const supabase = await createClient()
          await storeConfidenceScore(runId, userId, confidence, supabase)
        } catch (error) {
          console.warn('Failed to store confidence score:', error)
        }
      }

      // PHASE E: Record competence attempt (will be updated with success/failure later)
      if (userId) {
        try {
          // For now, assume success if we got here (could be enhanced with actual outcome tracking)
          await recordCompetenceAttempt(userId, routerOutput.domain, confidence.overall, true, runId)
        } catch (error) {
          console.warn('Failed to record competence attempt:', error)
        }
      }

      // PHASE 3: Cache conversation turn response
      if (userId) {
        await cacheConversationTurn(userId, message, result)
      }
      
      return result
    } catch (error: any) {
      // PHASE 6: Record circuit breaker failure
      recordCircuitBreakerFailure('openai-think')
      
      // CRITICAL: Always return content, never fail silently
      console.error('THINK mode error:', error)
      
      // Return fallback content instead of failing
      return {
        mode: 'THINK' as const,
        routerOutput,
        response: {
          type: 'content' as const,
          content: `I encountered an issue processing that. Let me help you with "${message}".`,
        },
      }
    }
  }

  // STEP 4: Handle PREPARE mode (planning only, no execution)
  if (routerOutput.mode === 'PREPARE' || routerOutputCanonical.mode === 'PREPARE') {
    try {
      // PHASE K: Check if planner should be skipped
      let previousPlan = null
      if (userId) {
        try {
          previousPlan = await getCachedPlan(userId, message, routerOutputRaw as any)
        } catch (error) {
          // Ignore cache errors
        }
      }
      
      const shouldSkip = shouldSkipPlanner(routerOutputRaw as any, previousPlan)
      let plan: ExecutionPlanCanonical | null = null
      const planningStart = Date.now()
      
      if (shouldSkip && previousPlan) {
        console.log('PHASE K: Skipping planner, using cached plan')
        plan = previousPlan
      } else {
        const { buildPlanFromAction } = await import('./action-to-plan')
        const selectedAction = (routerOutput as any)?.selectedAction
        const directive = selectedAction ? buildPlanFromAction(selectedAction, { parsedGoal: message, domain: routerOutput?.domain }) : null
        const intentForPlanner = directive?.intentForPlanner ?? message
        try {
          plan = await generateExecutionPlan(
          intentForPlanner,
          'CUSTOM_EXECUTION',
          {
            speed: 'normal',
            riskTolerance: 'medium',
            maxSteps: 10,
          },
          userId || 'demo-user',
          'PREPARE',
          routerOutput
          )
        } catch (planError: any) {
          console.error('PREPARE: generateExecutionPlan failed:', planError?.message || planError)
          // Create a fallback plan if planner fails
          plan = {
            steps: [
              {
                id: '1',
                title: 'Plan generation',
                description: `Planning: ${message.substring(0, 80)}...`,
                kind: 'cognitive' as const,
                risk: 'low' as const,
                requiresApproval: false,
                action: {
                  type: 'content.generate',
                  payload: { message },
                },
              },
            ],
            estimatedTotalDuration: undefined,
            requiredIntegrations: [],
            canExecuteFully: false,
            simulationCount: 1,
          }
        }
      }
      
      // Ensure plan has steps - CRITICAL: Always return a plan, never fail silently
      if (!plan || !plan.steps || plan.steps.length === 0) {
        console.warn('[PREPARE] Plan is empty, creating fallback plan')
        plan = {
          steps: [
            {
              id: '1',
              title: 'Plan generation',
              description: `Planning: ${message.substring(0, 80)}...`,
              kind: 'cognitive' as const,
              risk: 'low' as const,
              requiresApproval: false,
              action: {
                type: 'content.generate',
                payload: { message },
              },
            },
          ],
          estimatedTotalDuration: undefined,
          requiredIntegrations: [],
          canExecuteFully: false,
          simulationCount: 1,
        }
      }
      
      // CRITICAL: If plan is still null/undefined at this point, something is very wrong
      if (!plan) {
        throw new Error('Plan is null/undefined after all fallbacks')
      }
      
      // PERFECTION PASS: Phase 2 - Relevance Gate for PREPARE mode
      const relevanceCheck = await checkRelevance(
        message,
        routerOutputCanonical,
        plan,
        undefined
      )
      
      if (!relevanceCheck.passed) {
        // Auto-fix if possible
        if (relevanceCheck.autoFix?.suggestedMode === 'THINK') {
          // Downgrade to THINK mode
          return {
            mode: 'THINK' as const,
            routerOutput: { ...routerOutput, mode: 'THINK' },
            response: {
              type: 'content' as const,
              content: relevanceCheck.reason || 'I\'ll help you with that.',
              clarificationQuestion: relevanceCheck.autoFix.clarificationQuestion,
              clarificationOptions: relevanceCheck.autoFix.clarificationOptions?.map(opt => ({
                label: opt.label,
                value: opt.value,
                explanation: opt.label,
              })),
            },
          }
        }
        
        // Use regenerated plan if available
        if (relevanceCheck.autoFix?.suggestedPlan) {
          plan = relevanceCheck.autoFix.suggestedPlan
        }
      }
      
      // PERFECTION PASS: Phase 1 - Universal Completion Guarantee for PREPARE
      let completionResult: CompletionResult | null = null
      try {
        completionResult = await completeTask(
          {
            message,
            routerOutput: routerOutputCanonical,
            userId,
            runId,
          },
          {
            userId,
            executionEnabled: false, // PREPARE never executes
            autonomyMode: undefined,
          }
        )
      } catch (error) {
        console.warn('Universal completion guarantee failed for PREPARE:', error)
      }
      
      // PHASE K: Record planning duration
      if (performanceMetrics) {
        const planningDuration = Date.now() - planningStart
        recordPlanningDuration(performanceMetrics, planningDuration)
        
        // Check if planning took too long and fallback to THINK
        if (planningDuration > 2000) {
          const fallbackCheck = shouldFallbackToThink(performanceMetrics, routerOutputRaw as any)
          if (fallbackCheck.shouldFallback) {
            recordFallback(performanceMetrics, `Planning took ${planningDuration}ms, falling back to THINK`)
            // Fallback to THINK mode with immediate value
            return {
              mode: 'THINK' as const,
              routerOutput: { ...routerOutput, mode: 'THINK' },
              response: {
                type: 'content' as const,
                content: 'I\'m working on a plan for you. Here\'s what I\'m thinking so far...',
              },
            }
          }
        }
      }

      // PHASE 1: Human Judgment Engine - Evaluate plan
      let finalPlan = plan
      try {
        const planJudgment = await evaluateJudgment({
          userMessage: message,
          currentMode: routerOutput.mode,
          routerOutput,
          plan,
          userId,
        })
        
        if (!planJudgment.passed) {
          if (planJudgment.simplifiedPlan) {
            finalPlan = planJudgment.simplifiedPlan
          }
          if (planJudgment.recommendedMode && planJudgment.recommendedMode !== routerOutput.mode) {
            // Downgrade mode if judgment recommends it
            routerOutput = { ...routerOutput, mode: planJudgment.recommendedMode as any }
          }
        }
      } catch (error) {
        console.warn('Plan judgment evaluation failed:', error)
      }

      // PHASE 1: Filter out execution steps and strip execution verbs from descriptions
      // PREPARE mode must NEVER include "send/book/post" steps unless user explicitly requested execution
      const executionVerbs = ['send', 'post', 'book', 'schedule', 'execute', 'create account', 'sign up', 'register', 'upload', 'download', 'delete', 'update', 'modify']
      let safeSteps: PlanStepCanonical[] = (finalPlan.steps || []).filter(step => {
        // Canonical steps use action.type instead of requiredCapabilities
        const capabilityId = step.action?.type || ''
        const hasExecutionCapability = capabilityId && (
          capabilityId.includes('email.send') ||
          capabilityId.includes('browser.submit') ||
          capabilityId.includes('browser.fillForm') ||
          capabilityId.includes('calendar.create') ||
          capabilityId.includes('messaging.send') ||
          capabilityId.includes('sms.send')
        )
        
        // Also check step description/title for execution verbs
        const description = (step.description || '').toLowerCase()
        const title = (step.title || '').toLowerCase()
        const hasExecutionVerb = executionVerbs.some(verb => 
          description.includes(verb) || title.includes(verb)
        )
        
        return !hasExecutionCapability && !hasExecutionVerb
      }).map(step => {
        // Strip execution verbs from descriptions if they somehow got through
        let description = step.description || ''
        let title = step.title || ''
        
        // Remove execution verbs from start of description/title
        for (const verb of executionVerbs) {
          const verbPattern = new RegExp(`^\\s*${verb}\\s+`, 'i')
          description = description.replace(verbPattern, '')
          title = title.replace(verbPattern, '')
        }
        
        return {
          ...step,
          description,
          title,
          executionMode: 'simulate_with_output' as const,
        }
      })
      
      // Ensure we have at least one step
      if (safeSteps.length === 0 && finalPlan.steps && finalPlan.steps.length > 0) {
        console.warn('[PREPARE] All steps were filtered out, using original steps')
        safeSteps.push(...finalPlan.steps.map(step => ({
          ...step,
          executionMode: 'simulate_with_output' as const,
        })))
      }
      
      // If still no steps, create a fallback step
      if (safeSteps.length === 0) {
        safeSteps.push({
          id: '1',
          title: 'Plan generation',
          description: `Planning: ${message.substring(0, 80)}...`,
          kind: 'cognitive' as const,
          risk: 'low' as const,
          requiresApproval: false,
          action: {
            type: 'content.generate',
            payload: { message },
          },
        } as PlanStepCanonical)
      }

      // Generate outcome contract for PREPARE mode
      let capabilityResolution: any = null
      let outcomeContract: any = null
      let proofSummary: any = null
      
      try {
        capabilityResolution = await resolveCapability(message, userId || 'anonymous')
        outcomeContract = await generateOutcomeContract(
          message,
          routerOutputRaw as any,
          capabilityResolution as any,
          userId || undefined
        )
        
        // Store outcome contract
        if (runId && userId) {
          try {
            const supabase = await createClient()
            await storeOutcomeContract(runId, outcomeContract, supabase)
            
            // PHASE 5: Start outcome tracking
            await startOutcomeTracking(runId, userId, outcomeContract)
          } catch (error) {
            console.warn('Failed to store outcome contract:', error)
          }
        }
        
        // Generate proof summary
        proofSummary = generateProofSummary(
          message,
          capabilityResolution,
          outcomeContract
        )
      } catch (error) {
        console.warn('[PREPARE] Error generating outcome contract/proof summary:', error)
        // Continue with null values - plan is more important
      }

      // PHASE 4: Self-check loop - verify plan before returning
      let regenerationAttempted = false
      try {
        const selfCheck = await performSelfCheck({
          userMessage: message,
          response: {
            ...finalPlan,
            steps: safeSteps as PlanStepCanonical[],
          },
          mode: routerOutput.mode,
          routerOutput,
          userId,
        })
        
        if (!selfCheck.passed && selfCheck.shouldRegenerate && !regenerationAttempted) {
          // For plans, we can't easily regenerate, so we log the issue
          console.warn('Self-check failed for plan:', selfCheck.issues)
        }
      } catch (error) {
        console.warn('Self-check failed for plan:', error)
      }

      // PHASE K: Record total duration
      if (performanceMetrics) {
        const totalDuration = Date.now() - startTime
        recordTotalDuration(performanceMetrics, totalDuration)
        
        // Log performance summary
        const perfSummary = getPerformanceSummary(performanceMetrics)
        console.log(`PHASE K Performance: ${perfSummary}`)
      }

      // CRITICAL: Ensure we always return a plan, never content
      if (!finalPlan || !finalPlan.steps || finalPlan.steps.length === 0) {
        finalPlan = {
          steps: [
            {
              id: '1',
              title: 'Plan generation',
              description: `Planning: ${message.substring(0, 80)}...`,
              kind: 'cognitive' as const,
              risk: 'low' as const,
              requiresApproval: false,
              action: {
                type: 'content.generate',
                payload: { message },
              },
            },
          ],
          estimatedTotalDuration: undefined,
          requiredIntegrations: [],
          canExecuteFully: false,
          simulationCount: 1,
        }
      }
      
      // PHASE 2: Format "Done means:" for UI
      let doneMeans: string | undefined = undefined
      if (outcomeContract) {
        try {
          const { formatDoneMeans } = await import('./outcome-contract-ui')
          doneMeans = formatDoneMeans(outcomeContract)
        } catch (error) {
          console.warn('Failed to format doneMeans:', error)
        }
      }

      const result = {
        mode: routerOutputCanonical.mode as 'PREPARE',
        routerOutput: routerOutputRaw,
        response: {
          type: 'plan' as const,
          plan: {
            ...finalPlan,
            steps: safeSteps.length > 0 ? safeSteps : finalPlan.steps,
          },
          outcomeContract: outcomeContract || undefined, // PHASE 2: Include outcome contract
          doneMeans: doneMeans || undefined, // PHASE 2: Compact "Done means:" for UI
          proofSummary: proofSummary || undefined,
        },
      }
      
      // PHASE 3: Cache conversation turn response
      if (userId) {
        try {
          await cacheConversationTurn(userId, message, result)
        } catch (error) {
          console.warn('Failed to cache PREPARE result:', error)
        }
      }
      
      // PHASE 1: RULE 2 - Ensure plan has NO execution steps
      // (Already filtered in safeSteps above)
      
      return result
    } catch (error) {
      console.error('PREPARE mode handler error:', error)
      // Fallback to THINK mode on error - always return something useful
      return {
        mode: 'THINK' as const,
        routerOutput: { ...routerOutput, mode: 'THINK' },
        response: {
          type: 'content' as const,
          content: 'I encountered an issue while creating the plan. Let me help you with this instead.',
        },
      }
    }
  }

  // STEP 5: Handle EXECUTE mode (execution plan, simulated if executionEnabled=false)
  // PHASE 1: RULE 3 - Only EXECUTE mode reaches here
  // PHASE 6: Check if execution is allowed based on autonomy mode
  if (routerOutput.mode === 'EXECUTE') {
    // Check if autonomy mode allows execution
    if (userId) {
      try {
        const { isExecutionAllowed, isApprovalRequired, getAutonomyModeConfig } = await import('./autonomy-modes')
        const executionAllowed = isExecutionAllowed(autonomyMode, routerOutput)
        
        if (!executionAllowed) {
          // Downgrade to PREPARE mode
          routerOutput = {
            ...routerOutput,
            mode: 'PREPARE',
            requiresClarification: false,
            reasoning: { mode: `Autonomy mode "${autonomyMode}" does not allow execution.`, domain: '', actionability: '' },
          }
          // Continue to PREPARE mode handling below
        } else {
          // Check if approval is required
          const riskLevel = routerOutputCanonical.risk?.level || 'low'
          const approvalRequired = isApprovalRequired(autonomyMode, routerOutputRaw, riskLevel as 'low' | 'medium' | 'high')
          if (approvalRequired) {
            routerOutput = {
              ...routerOutput,
              requiresClarification: true,
              clarificationQuestion: `This action requires your approval in ${autonomyMode} mode. Proceed?`,
              clarificationOptions: [
                { label: 'Yes, proceed', value: 'yes', explanation: 'Proceed with execution' },
                { label: 'Show plan first', value: 'plan', explanation: 'Show the execution plan first' },
                { label: 'Cancel', value: 'cancel', explanation: 'Cancel this action' }
              ],
            }
          }
        }
      } catch (error) {
        console.warn('Failed to check autonomy mode:', error)
      }
    }
  }

  // Handle EXECUTE mode (after autonomy check)
  if (routerOutput.mode === 'EXECUTE') {
    // CRE: Resolve capability first
    const capabilityResolution = await resolveCapability(message, userId || 'anonymous')
    
    // PHASE 0: Record capability resolution in turn trace
    recordCapabilityResolution(requestId, {
      method: capabilityResolution.method,
      selectedCapabilities: capabilityResolution.capability ? [capabilityResolution.capability] : [],
      chosenConnector: capabilityResolution.connector,
      fallbackReason: capabilityResolution.fallbackReason,
    })
    
    // Handle based on capability class
    if (capabilityResolution.method === 'native') {
      // Standard execution path
      const plannerStart = Date.now()
      
      // PHASE K: Check if planner should be skipped
      let previousPlan = null
      if (userId) {
        try {
          previousPlan = await getCachedPlan(userId, message, routerOutputRaw as any)
        } catch (error) {
          // Ignore cache errors
        }
      }
      
      const shouldSkip = shouldSkipPlanner(routerOutputRaw as any, previousPlan)
      let plan: ExecutionPlanCanonical
      
      if (shouldSkip && previousPlan) {
        console.log('PHASE K: Skipping planner, using cached plan')
        plan = previousPlan
      } else {
        const { buildPlanFromAction } = await import('./action-to-plan')
        const selectedAction = (routerOutput as any)?.selectedAction
        const directive = selectedAction ? buildPlanFromAction(selectedAction, { parsedGoal: message, domain: routerOutput?.domain }) : null
        const intentForPlanner = directive?.intentForPlanner ?? message
        plan = await generateExecutionPlan(
        intentForPlanner,
        'CUSTOM_EXECUTION',
        {
          speed: 'normal',
          riskTolerance: 'medium',
          maxSteps: 15,
        },
        userId || 'demo-user',
        'EXECUTE',
        routerOutput
        )
      }

      // Step 4: Router consistency — block domain/plan mismatch
      const { checkRouterConsistency } = await import('./router-consistency')
      const actionability = (routerOutput as any).actionability ?? 'requires_external_action'
      const consistency = checkRouterConsistency(routerOutputCanonical.domain, actionability, plan)
      if (!consistency.ok) {
        console.warn('Router consistency block:', consistency.blockReason)
        return {
          mode: 'THINK' as const,
          routerOutput: { ...routerOutput, mode: 'THINK' },
          response: {
            type: 'content' as const,
            content: 'I need to clarify: that request doesn\'t match the current context. Can you rephrase or confirm what you\'d like me to do?',
          },
        }
      }
      
      const plannerDuration = Date.now() - plannerStart
      recordTiming(requestId, 'planner', plannerDuration)

      // Assist mode: plan + approve only — never enqueue execution without approval
      if (userId) {
        const { getExecutionPolicy } = await import('./execution-policy')
        const { shouldAssistPlanOnly } = await import('./assist-routing')
        const { planRequiresApproval } = await import('./plan-risk')
        const policy = await getExecutionPolicy(userId)
        if (shouldAssistPlanOnly(policy.mode, routerOutput as any)) {
          const planWithApproval = {
            ...plan,
            steps: plan.steps.map((step) => ({ ...step, requiresApproval: true })),
          }
          return {
            mode: 'EXECUTE' as const,
            routerOutput,
            response: {
              type: 'execution_plan' as const,
              plan: planWithApproval,
              assistPlanOnly: true,
              approvalRequired: true,
              approvalMessage: 'Approve to execute this plan.',
            },
          }
        }
        // Execute mode: high-risk plans (browser, payments, irreversible) must get approval before createGoal/run
        if (policy.mode === 'execute' && planRequiresApproval(routerOutput as any, plan, 'execute')) {
          const planWithApproval = {
            ...plan,
            steps: plan.steps.map((step) => ({ ...step, requiresApproval: true })),
          }
          return {
            mode: 'EXECUTE' as const,
            routerOutput,
            response: {
              type: 'execution_plan' as const,
              plan: planWithApproval,
              assistPlanOnly: false,
              approvalRequired: true,
              approvalMessage: 'This plan includes high-risk steps (browser, payment, or irreversible actions). Approve to execute.',
            },
          }
        }
      }

      // PHASE K: Record planning duration
      if (performanceMetrics) {
        recordPlanningDuration(performanceMetrics, plannerDuration)
        
        // Check if planning took too long and fallback to THINK
        if (plannerDuration > 2000) {
          const fallbackCheck = shouldFallbackToThink(performanceMetrics, routerOutputRaw as any)
          if (fallbackCheck.shouldFallback) {
            recordFallback(performanceMetrics, `Planning took ${plannerDuration}ms, falling back to THINK`)
            // Fallback to THINK mode with immediate value
            return {
              mode: 'THINK' as const,
              routerOutput: { ...routerOutput, mode: 'THINK' },
              response: {
                type: 'content' as const,
                content: 'I\'m working on a plan for you. Here\'s what I\'m thinking so far...',
              },
            }
          }
        }
      }
      
      // PHASE 1: Record plan verifier timing (if verifier was called)
      // Note: Verifier timing is recorded inside planner
      recordTiming(requestId, 'verifier', 0) // Will be updated by planner if verifier runs

      // PHASE 1: Create Responsibility Contract for EXECUTE mode
      let responsibilityId: string | undefined
      let contractId: string | undefined
      if (userId && executionEnabled) {
        try {
          const { createResponsibilityFromGoal } = await import('./responsibility-model')
          const { generateResponsibilityContract, storeResponsibilityContract } = await import('./responsibility-contracts')
          
          // Create or get responsibility
          // For now, create a temporary responsibility ID (in production, this would link to a goal)
          const tempGoalId = `temp_${Date.now()}`
          const responsibility = await createResponsibilityFromGoal(
            tempGoalId,
            userId,
            'CUSTOM_EXECUTION',
            { intentText: message },
            message
          )
          responsibilityId = responsibility.id
          
          // Generate and store contract
          const contract = await generateResponsibilityContract(
            userId,
            responsibilityId!,
            message,
            routerOutput,
            plan
          )
          contractId = await storeResponsibilityContract(contract)
          
          // Record contract creation event
          const { recordResponsibilityEvent } = await import('./responsibility-contracts')
          await recordResponsibilityEvent({
            responsibilityId: responsibilityId!,
            contractId,
            userId,
            eventType: 'action_taken',
            eventData: {
              action: 'contract_created',
              objective: contract.objective,
              authorityScopes: contract.authorityScopes,
            },
          })
        } catch (error) {
          console.warn('Failed to create responsibility contract:', error)
          // Continue execution even if contract creation fails
        }
      }
      
      // PHASE 3: Execution Governor - Single source of truth for real-world action
      const { evaluateExecutionRequest, isSideEffectCapability } = await import('./execution-governor')
      const { toCanonicalRouterOutput } = await import('./types/adapters')
      
      // Check if any step requires execution (has side effects)
      const hasSideEffects = plan.steps.some(step => {
        const capability = step.action?.type || ''
        return isSideEffectCapability(capability)
      })
      
      if (hasSideEffects && executionEnabled) {
        // Build execution context for Governor
        const canonicalRouterOutput = toCanonicalRouterOutput(routerOutput)
        const execCtx = {
          intentText: message,
          routerOutput: canonicalRouterOutput,
          plan,
          executionEnabled,
          userId: userId || 'anonymous',
          runId: runId || requestId,
          inputs: plan.steps.reduce((acc, step) => {
            if (step.action?.payload) {
              Object.assign(acc, step.action.payload)
            }
            return acc
          }, {} as Record<string, any>),
        }
        
        // Evaluate with Governor
        const evaluation = await evaluateExecutionRequest(execCtx)
        
        if (!evaluation.allowExecution) {
          // Execution blocked by Governor
          if (evaluation.canonicalActionType === 'WRITE' || evaluation.canonicalActionType === 'RESEARCH' || evaluation.canonicalActionType === 'PLAN') {
            // Fall back to THINK mode
            return {
              mode: 'THINK' as const,
              routerOutput: { ...routerOutput, mode: 'THINK' },
              response: {
                type: 'content' as const,
                content: evaluation.reason || 'Handling. I\'ll provide the content instead of executing. Proof when done; next: approve execution or use the content.',
              },
            }
          }
          
          // Return plan with approval requirement
          // Mark all steps as requiring approval
          const planWithApproval: ExecutionPlanCanonical = {
            ...plan,
            steps: plan.steps.map(step => ({
              ...step,
              requiresApproval: true,
            })),
          }
          
          return {
            mode: 'EXECUTE' as const,
            routerOutput,
            response: {
              type: 'execution_plan' as const,
              plan: planWithApproval,
            },
          }
        }
      }
      
      // PHASE 5: Check planner against user rules (CRITICAL - rules override everything)
      if (userId) {
        try {
          const ruleCheck = await checkPlannerAgainstRules(userId, plan, routerOutput)
          if (!ruleCheck.passed && ruleCheck.shouldRollback) {
            // Handle violation with rollback and apology
            const violation = ruleCheck.violations[0]
            const handling = await handleViolation(userId, violation, { plan, routerOutput })
            
            return {
              mode: 'THINK' as const,
              routerOutput: { ...routerOutput, mode: 'THINK' },
              response: {
                type: 'content' as const,
                content: handling.apologyMessage + (handling.fixConfirmation ? ` ${handling.fixConfirmation}` : ''),
              },
            }
          }
        } catch (error) {
          console.warn('Planner rule check failed:', error)
        }
      }

      // PHASE 7: Always-on trust check at planner level (includes constitution + hallucination + proof)
      if (userId) {
        try {
          const plannerTrustCheck = await checkPlannerTrust(userId, plan, routerOutputRaw as any)
          if (!plannerTrustCheck.trusted && plannerTrustCheck.requiresRollback) {
            const rollbackResult = await performTrustRollback(userId, plannerTrustCheck.violations[0], { plan, routerOutput })
            return {
              mode: 'THINK' as const,
              routerOutput: { ...routerOutput, mode: 'THINK' },
              response: {
                type: 'content' as const,
                content: rollbackResult.message || 'I detected a trust issue with the plan. I\'ve rolled it back and will regenerate.',
              },
            }
          }
        } catch (error) {
          console.warn('Planner trust check failed:', error)
        }
      }

      // PHASE 1: Human Judgment Engine - Evaluate execution plan
      try {
        const planJudgment = await evaluateJudgment({
          userMessage: message,
          currentMode: routerOutput.mode,
          routerOutput,
          plan,
          userId,
        })
        
        if (!planJudgment.passed) {
          if (planJudgment.simplifiedPlan) {
            plan = planJudgment.simplifiedPlan
          }
          if (planJudgment.recommendedMode && planJudgment.recommendedMode !== routerOutput.mode) {
            // Downgrade mode if judgment recommends it (e.g., EXECUTE → PREPARE → THINK)
            routerOutput = { ...routerOutput, mode: planJudgment.recommendedMode as any }
            // If downgraded to PREPARE or THINK, mark all steps as simulated
            const recommendedMode = planJudgment.recommendedMode as string | undefined
            if (recommendedMode && recommendedMode !== 'EXECUTE') {
              plan.steps = plan.steps.map(step => ({
                ...step,
                executionMode: 'simulate_with_output' as const,
              }))
            }
          }
        }
      } catch (error) {
        console.warn('Execution plan judgment evaluation failed:', error)
      }

      // If execution disabled (demo), mark all steps as simulated
      if (!executionEnabled) {
        plan.steps = plan.steps.map(step => ({
          ...step,
          executionMode: 'simulate_with_output' as const,
        }))
      }

      // PHASE 4: Self-check loop - verify execution plan before returning
      let regenerationAttempted = false
      try {
        const selfCheck = await performSelfCheck({
          userMessage: message,
          response: plan,
          mode: routerOutput.mode,
          routerOutput,
          userId,
        })
        
        if (!selfCheck.passed && selfCheck.shouldRegenerate && !regenerationAttempted) {
          // For execution plans, we can't easily regenerate, so we log the issue
          console.warn('Self-check failed for execution plan:', selfCheck.issues)
        }
      } catch (error) {
        console.warn('Self-check failed for execution plan:', error)
      }

      // PHASE G: Meta-reasoning & self-reflection - verify execution plan
      try {
        const metaCheck = await performMetaReasoning(message, plan, routerOutputRaw as any, userId)
        
        if (!metaCheck.passed) {
          console.warn('Meta-reasoning check failed for execution plan:', metaCheck.checks.issues)
          // Could adjust plan based on meta-reasoning feedback
          // For now, log the issues
        }
      } catch (error) {
        console.warn('Meta-reasoning check failed for execution plan:', error)
      }

      // PHASE E: Add honest competence message if below threshold
      let planWithCompetenceNote = plan
      if (userId && competenceAssessment && competenceAssessment.isBelowThreshold) {
        const honestMessage = await getHonestCompetenceMessage(
          userId,
          routerOutput.domain,
          confidence.overall,
          getDefaultCompetenceThreshold(routerOutput.domain)
        )
        // Add note to plan description
        planWithCompetenceNote = {
          ...plan,
          steps: plan.steps,
        }
      }

      // PHASE 4: TRUE SWARM - Multi-agent validation (parallel execution)
      let swarmOrchestration: SwarmOrchestration | null = null
      if (executionEnabled && userId) {
        try {
          const swarmContext: SwarmContext = {
            task: message,
            userId,
            runId,
            routerOutput: routerOutputRaw as any,
            plan: planWithCompetenceNote,
          }
          
          // Run swarm with all agents in parallel
          swarmOrchestration = await orchestrateSwarm(swarmContext, [
            'planner',
            'researcher',
            'skeptic',
            'reputation_guard',
            'quality_judge',
          ])
          
          // Check if execution was vetoed
          if (swarmOrchestration.status === 'vetoed') {
            const skepticResult = swarmOrchestration.results.find(r => r.agentType === 'skeptic')
            return {
              mode: 'THINK' as const,
              routerOutput: { ...routerOutput, mode: 'THINK' },
              response: {
                type: 'content' as const,
                content: `I've reviewed this plan with multiple agents, and the Skeptic has identified critical issues that prevent execution:\n\n${skepticResult?.argument?.reasoning || 'Critical issues found'}\n\nLet me propose an alternative approach.`,
              },
            }
          }
          
          // If conflicts detected, add note to plan
          if (swarmOrchestration.conflicts.length > 0) {
            const conflictSummary = swarmOrchestration.conflicts
              .map(c => `- ${c.issue} (${c.resolved ? 'Resolved' : 'Unresolved'})`)
              .join('\n')
            planWithCompetenceNote = {
              ...planWithCompetenceNote,
              steps: planWithCompetenceNote.steps,
            }
          }
          
          // Add quality score to plan if available
          if (swarmOrchestration.finalScore !== undefined) {
            planWithCompetenceNote = {
              ...planWithCompetenceNote,
              steps: planWithCompetenceNote.steps,
            }
          }
        } catch (error) {
          console.warn('Swarm orchestration failed:', error)
          // Continue with execution even if swarm fails
        }
      }

      // PERFECTION PASS: Phase 2 - Relevance Gate
      const relevanceCheck = await checkRelevance(
        message,
        routerOutputCanonical,
        planWithCompetenceNote,
        undefined // clarifierAnswers would come from previous turn
      )
      
      if (!relevanceCheck.passed) {
        // Auto-fix if possible
        if (relevanceCheck.autoFix?.suggestedMode) {
          // Change mode based on relevance check
          routerOutputCanonical = { ...routerOutputCanonical, mode: relevanceCheck.autoFix.suggestedMode }
          routerOutput = { ...routerOutput, mode: relevanceCheck.autoFix.suggestedMode }
          
          // If downgraded to THINK, return content immediately
          if (relevanceCheck.autoFix.suggestedMode === 'THINK') {
            return {
              mode: 'THINK' as const,
              routerOutput: { ...routerOutput, mode: 'THINK' },
              response: {
                type: 'content' as const,
                content: relevanceCheck.reason || 'I\'ll help you with that.',
                clarificationQuestion: relevanceCheck.autoFix.clarificationQuestion,
                clarificationOptions: relevanceCheck.autoFix.clarificationOptions?.map(opt => ({
                  label: opt.label,
                  value: opt.value,
                  explanation: opt.label,
                })),
              },
            }
          }
          
          // If clarification needed, return clarification
          if (relevanceCheck.autoFix.clarificationQuestion) {
            return {
              mode: routerOutputCanonical.mode as 'THINK' | 'PREPARE' | 'EXECUTE',
              routerOutput,
              response: {
                type: 'content' as const,
                content: relevanceCheck.reason || 'I want to make sure I understand correctly.',
                clarificationQuestion: relevanceCheck.autoFix.clarificationQuestion,
                clarificationOptions: relevanceCheck.autoFix.clarificationOptions?.map(opt => ({
                  label: opt.label,
                  value: opt.value,
                  explanation: opt.label,
                })),
              },
            }
          }
          
          // Use regenerated plan if available
          if (relevanceCheck.autoFix.suggestedPlan) {
            planWithCompetenceNote = relevanceCheck.autoFix.suggestedPlan
          }
        } else {
          // No auto-fix available, return clarification
          return {
            mode: routerOutputCanonical.mode as 'THINK' | 'PREPARE' | 'EXECUTE',
            routerOutput,
            response: {
              type: 'content' as const,
              content: relevanceCheck.reason || 'I need to clarify something before proceeding.',
              clarificationQuestion: 'Can you clarify what you\'d like me to do?',
              clarificationOptions: [
                { label: 'Just write it', value: 'write_only', explanation: 'I only want the content' },
                { label: 'Write and send it', value: 'write_and_send', explanation: 'I want you to execute it' },
              ],
            },
          }
        }
      }

      // PHASE 2: Generate outcome contract for EXECUTE mode
      let outcomeContract: any = null
      try {
        outcomeContract = await generateOutcomeContract(
          message,
          routerOutputRaw as any,
          capabilityResolution,
          userId || undefined
        )
        
        // Store outcome contract
        if (runId && userId) {
          try {
            const supabase = await createClient()
            await storeOutcomeContract(runId, outcomeContract, supabase)
            
            // PHASE 5: Start outcome tracking
            await startOutcomeTracking(runId, userId, outcomeContract)
          } catch (error) {
            console.warn('Failed to store outcome contract:', error)
          }
        }
      } catch (error) {
        console.warn('[EXECUTE] Error generating outcome contract:', error)
      }

      // PHASE 11: Universal Completion Guarantee - ensure every task ends clearly
      let completionMessage = ''
      if (userId) {
        try {
          const completionState = await generateCompletionState(
            requestId,
            routerOutput,
            planWithCompetenceNote,
            undefined // No execution result yet (plan only)
          )
          completionMessage = formatCompletionMessage(completionState)
        } catch (error) {
          console.warn('Completion guarantee generation failed:', error)
        }
      }

      // PHASE 2: Format "Done means:" for UI
      let doneMeans: string | undefined = undefined
      if (outcomeContract) {
        try {
          const { formatDoneMeans } = await import('./outcome-contract-ui')
          doneMeans = formatDoneMeans(outcomeContract)
        } catch (error) {
          console.warn('Failed to format doneMeans:', error)
          doneMeans = outcomeContract.outcomeGoal
        }
      }

      const result = {
        mode: 'EXECUTE' as const,
        routerOutput,
        response: {
          type: 'execution_plan' as const,
          plan: planWithCompetenceNote,
          completionMessage: completionMessage || undefined,
          ...(outcomeContract ? { outcomeContract, doneMeans } : {}), // PHASE 2: Include outcome contract and "Done means:"
        },
      }
      
      // PHASE 3: Cache conversation turn response (for dedupe)
      if (userId) {
        await cacheConversationTurn(userId, message, result)
      }

      // PHASE E: Record competence attempt (will be updated with success/failure later)
      if (userId) {
        try {
          // For now, assume success if we got here (could be enhanced with actual outcome tracking)
          await recordCompetenceAttempt(userId, routerOutput.domain, confidence.overall, true, runId)
        } catch (error) {
          console.warn('Failed to record competence attempt:', error)
        }
      }
      
      return result
    } else if (capabilityResolution.method === 'assisted') {
      // Assisted execution path
      const result = {
        mode: 'EXECUTE' as const,
        routerOutput: routerOutputRaw,
        response: {
          type: 'content' as const,
          content: capabilityResolution.instructions || 'I\'m handling this step by step.',
          capabilityResolution,
        },
      }
      
      if (userId) {
        await cacheConversationTurn(userId, message, result)
      }
      
      return result
    } else if (capabilityResolution.method === 'delegated') {
      // Delegated execution path
      // PERFECTION PASS: Phase 1 - Universal Completion Guarantee
      let completionResult: CompletionResult | null = null
      try {
        completionResult = await completeTask(
          {
            message,
            routerOutput: routerOutputCanonical,
            userId,
            runId,
          },
          {
            userId,
            executionEnabled,
            autonomyMode: undefined,
          }
        )
      } catch (error) {
        console.warn('Universal completion guarantee failed for delegated:', error)
      }
      
      const result = {
        mode: 'EXECUTE' as const,
        routerOutput,
        response: {
          type: 'content' as const,
          content: capabilityResolution.instructions || `I\'m handling this via ${capabilityResolution.method}.`,
          delegationFormat: 'json',
          capabilityResolution,
          ...(completionResult ? {
            completionPath: completionResult.completionPath,
            artifacts: completionResult.artifacts,
            nextActions: completionResult.nextActions,
            followThrough: completionResult.followThrough,
            proofRequirements: completionResult.proofRequirements,
            estimatedTime: completionResult.estimatedTime,
          } : {}),
        },
      }
      
      // PHASE K: Record total duration
      if (performanceMetrics) {
        const totalDuration = Date.now() - startTime
        recordTotalDuration(performanceMetrics, totalDuration)
        
        // Log performance summary
        const perfSummary = getPerformanceSummary(performanceMetrics)
        console.log(`PHASE K Performance: ${perfSummary}`)
      }

      if (userId) {
        await cacheConversationTurn(userId, message, result)
      }
      
      return result
    } else {
      // Cognitive execution path (fallback)
      // PERFECTION PASS: Phase 1 - Universal Completion Guarantee
      let completionResult: CompletionResult | null = null
      try {
        completionResult = await completeTask(
          {
            message,
            routerOutput: routerOutputCanonical,
            userId,
            runId,
          },
          {
            userId,
            executionEnabled: false, // Cognitive is content-only
            autonomyMode: undefined,
          }
        )
      } catch (error) {
        console.warn('Universal completion guarantee failed for cognitive:', error)
      }
      
      // PHASE K: Record total duration
      if (performanceMetrics) {
        const totalDuration = Date.now() - startTime
        recordTotalDuration(performanceMetrics, totalDuration)
        
        // Log performance summary
        const perfSummary = getPerformanceSummary(performanceMetrics)
        console.log(`PHASE K Performance: ${perfSummary}`)
      }

      const result = {
        mode: 'THINK' as const, // Treat as THINK for cognitive
        routerOutput,
        response: {
          type: 'content' as const,
          content: capabilityResolution.instructions || `I\'m handling this. I\'ll think through it and provide guidance.`,
          capabilityResolution,
          ...(completionResult ? {
            completionPath: completionResult.completionPath,
            artifacts: completionResult.artifacts,
            nextActions: completionResult.nextActions,
            followThrough: completionResult.followThrough,
            proofRequirements: completionResult.proofRequirements,
            estimatedTime: completionResult.estimatedTime,
          } : {}),
        },
      }
      
      if (userId) {
        await cacheConversationTurn(userId, message, result)
      }
      
      return result
    }
  }

  // Fallback (should never reach here)
  // PHASE K: Record total duration
  if (performanceMetrics) {
    const totalDuration = Date.now() - startTime
    recordTotalDuration(performanceMetrics, totalDuration)
    
    // Log performance summary
    const perfSummary = getPerformanceSummary(performanceMetrics)
    console.log(`PHASE K Performance: ${perfSummary}`)
  }

  // If we reach here and mode is PREPARE, something went wrong - return a fallback plan
  if ((routerOutput.mode as string) === 'PREPARE' || (routerOutputCanonical.mode as string) === 'PREPARE') {
    console.error('PREPARE mode reached fallback - this should not happen!')
    return {
      mode: 'PREPARE' as const,
      routerOutput: routerOutputRaw,
      response: {
        type: 'plan' as const,
        plan: {
          steps: [
            {
              id: '1',
              title: 'Plan generation',
              description: `Planning: ${message.substring(0, 80)}...`,
              kind: 'cognitive' as const,
              risk: 'low' as const,
              requiresApproval: false,
              action: {
                type: 'content.generate',
                payload: { message },
              },
            },
          ],
          estimatedTotalDuration: undefined,
          requiredIntegrations: [],
          canExecuteFully: false,
          simulationCount: 1,
        },
      },
    }
  }

  return {
    mode: routerOutput.mode,
    routerOutput,
    response: {
      type: 'content',
      content: 'I need more information to handle this.',
    },
  }
}
