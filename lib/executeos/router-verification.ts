/**
 * PHASE 5: Perfect Router (Never Misroutes)
 * 
 * Router Verification Layer
 * 
 * Double-checks routing decisions to prevent misrouting, especially:
 * - THINK requests routed to EXECUTE (critical)
 * - EXECUTE requests routed to THINK (less critical but still important)
 * - Low confidence routing decisions
 * 
 * Key Principle: When in doubt, default to THINK mode (safe default)
 */

import { getOpenAIClient } from '@/lib/openai'
import { RouterOutput } from './router'
import { createClient } from '@/lib/supabase/server'

export interface RouterVerificationResult {
  verified: boolean
  originalMode: 'THINK' | 'PREPARE' | 'EXECUTE'
  verifiedMode: 'THINK' | 'PREPARE' | 'EXECUTE'
  confidence: number
  reasoning: string
  misrouteDetected: boolean
  misrouteReason?: string
  shouldDowngrade: boolean // Downgrade EXECUTE -> PREPARE -> THINK if uncertain
}

const EXECUTE_VERIFICATION_THRESHOLD = 0.95 // Very high threshold for EXECUTE
const THINK_VERIFICATION_THRESHOLD = 0.85 // High threshold for THINK
const PREPARE_VERIFICATION_THRESHOLD = 0.90 // High threshold for PREPARE

/**
 * Verify router output to prevent misrouting
 */
export async function verifyRouterOutput(
  message: string,
  routerOutput: RouterOutput,
  userId?: string,
  runId?: string
): Promise<RouterVerificationResult> {
  const openai = getOpenAIClient()

  // CRITICAL: If router says EXECUTE but confidence is low, verify immediately
  if (routerOutput.mode === 'EXECUTE' && routerOutput.confidence.mode < EXECUTE_VERIFICATION_THRESHOLD) {
    return await verifyExecuteRouting(message, routerOutput, userId, runId)
  }

  // CRITICAL: If router says THINK but message has execution keywords, verify
  if (routerOutput.mode === 'THINK' && hasExecutionKeywords(message)) {
    return await verifyThinkRouting(message, routerOutput, userId, runId)
  }

  // If confidence is low for any mode, verify
  if (routerOutput.confidence.mode < 0.8) {
    return await verifyLowConfidenceRouting(message, routerOutput, userId, runId)
  }

  // Otherwise, trust the router
  return {
    verified: true,
    originalMode: routerOutput.mode,
    verifiedMode: routerOutput.mode,
    confidence: routerOutput.confidence.mode,
    reasoning: 'Router output verified - high confidence',
    misrouteDetected: false,
    shouldDowngrade: false,
  }
}

/**
 * Verify EXECUTE routing (critical - prevent accidental execution)
 */
async function verifyExecuteRouting(
  message: string,
  routerOutput: RouterOutput,
  userId?: string,
  runId?: string
): Promise<RouterVerificationResult> {
  const openai = getOpenAIClient()

  const prompt = `You are a router verification agent. Your job is to prevent misrouting.

CRITICAL RULE: When in doubt, default to THINK mode (safe default).

Original Router Decision:
- Mode: ${routerOutput.mode}
- Confidence: ${routerOutput.confidence.mode}
- Domain: ${routerOutput.domain}
- Actionability: ${routerOutput.actionability}
- Reasoning: ${routerOutput.reasoning.mode}

User Message: "${message}"

VERIFY if EXECUTE mode is correct. Consider:
1. Does the user explicitly request real-world action (send, post, apply, book, etc.)?
2. Is there ANY ambiguity about execution intent?
3. Could this be content generation (write, draft, script) that should be THINK mode?
4. Are there execution keywords that might be metaphorical (e.g., "send me ideas" = THINK)?

EXAMPLES OF MISROUTING:
- "Write a sales script" → Should be THINK, NOT EXECUTE
- "Draft an email" → Should be PREPARE or THINK, NOT EXECUTE
- "Create a plan" → Should be PREPARE, NOT EXECUTE
- "Send me ideas" → Should be THINK, NOT EXECUTE (metaphorical "send")

EXAMPLES OF CORRECT EXECUTE ROUTING:
- "Send this email to 100 leads" → EXECUTE (explicit send)
- "Apply to 10 jobs" → EXECUTE (explicit apply)
- "Post this on social media" → EXECUTE (explicit post)

Return JSON:
{
  "verified": boolean,
  "verifiedMode": "THINK" | "PREPARE" | "EXECUTE",
  "confidence": 0.0-1.0,
  "reasoning": "Why this mode is correct",
  "misrouteDetected": boolean,
  "misrouteReason": "Why original routing was wrong (if misroute detected)",
  "shouldDowngrade": boolean
}`

  try {
    const result = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a router verification agent. Prevent misrouting, especially THINK requests routed to EXECUTE. When in doubt, default to THINK mode.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' as const },
      temperature: 0.2, // Low temperature for consistent verification
      max_tokens: 500,
    })

    const verification = JSON.parse(result.choices[0]?.message?.content || '{}')

    const verifiedMode = verification.verifiedMode || routerOutput.mode
    const misrouteDetected = verifiedMode !== routerOutput.mode

    // Log misroute if detected
    if (misrouteDetected && userId) {
      await logMisroute(userId, message, routerOutput, verifiedMode, verification.misrouteReason)
    }

    return {
      verified: verification.verified !== false,
      originalMode: routerOutput.mode,
      verifiedMode,
      confidence: verification.confidence || routerOutput.confidence.mode,
      reasoning: verification.reasoning || 'Verification completed',
      misrouteDetected,
      misrouteReason: verification.misrouteReason,
      shouldDowngrade: misrouteDetected && (routerOutput.mode === 'EXECUTE' && verifiedMode !== 'EXECUTE'),
    }
  } catch (error) {
    console.warn('Router verification failed:', error)
    // On error, default to safe mode (THINK) if original was EXECUTE
    if (routerOutput.mode === 'EXECUTE' && routerOutput.confidence.mode < EXECUTE_VERIFICATION_THRESHOLD) {
      return {
        verified: false,
        originalMode: routerOutput.mode,
        verifiedMode: 'THINK',
        confidence: 0.5,
        reasoning: 'Verification failed, defaulting to THINK mode for safety',
        misrouteDetected: true,
        misrouteReason: 'Verification error - defaulting to safe mode',
        shouldDowngrade: true,
      }
    }
    // Otherwise, trust original routing
    return {
      verified: true,
      originalMode: routerOutput.mode,
      verifiedMode: routerOutput.mode,
      confidence: routerOutput.confidence.mode,
      reasoning: 'Verification failed, trusting original router',
      misrouteDetected: false,
      shouldDowngrade: false,
    }
  }
}

/**
 * Verify THINK routing (check if it should actually be EXECUTE)
 */
async function verifyThinkRouting(
  message: string,
  routerOutput: RouterOutput,
  userId?: string,
  runId?: string
): Promise<RouterVerificationResult> {
  // If router says THINK but has execution keywords, double-check
  // But be conservative - only upgrade if VERY confident
  const openai = getOpenAIClient()

  const prompt = `You are a router verification agent. Verify if THINK mode is correct.

Original Router Decision:
- Mode: ${routerOutput.mode}
- Confidence: ${routerOutput.confidence.mode}
- User Message: "${message}"

Check if the user actually wants execution. Only upgrade to EXECUTE if:
1. User explicitly requests real-world action
2. No ambiguity about execution intent
3. High confidence (>0.95)

Return JSON:
{
  "verified": boolean,
  "verifiedMode": "THINK" | "PREPARE" | "EXECUTE",
  "confidence": 0.0-1.0,
  "reasoning": "Why this mode is correct",
  "misrouteDetected": boolean
}`

  try {
    const result = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a router verification agent. Be conservative - only upgrade THINK to EXECUTE if very confident.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.2,
      max_tokens: 300,
    })

    const verification = JSON.parse(result.choices[0]?.message?.content || '{}')
    const verifiedMode = verification.verifiedMode || routerOutput.mode
    const misrouteDetected = verifiedMode !== routerOutput.mode

    if (misrouteDetected && userId) {
      await logMisroute(userId, message, routerOutput, verifiedMode, verification.misrouteReason)
    }

    return {
      verified: verification.verified !== false,
      originalMode: routerOutput.mode,
      verifiedMode,
      confidence: verification.confidence || routerOutput.confidence.mode,
      reasoning: verification.reasoning || 'Verification completed',
      misrouteDetected,
      shouldDowngrade: false,
    }
  } catch (error) {
    console.warn('Think routing verification failed:', error)
    // On error, trust original THINK routing (safe)
    return {
      verified: true,
      originalMode: routerOutput.mode,
      verifiedMode: routerOutput.mode,
      confidence: routerOutput.confidence.mode,
      reasoning: 'Verification failed, trusting original THINK routing',
      misrouteDetected: false,
      shouldDowngrade: false,
    }
  }
}

/**
 * Verify low confidence routing
 */
async function verifyLowConfidenceRouting(
  message: string,
  routerOutput: RouterOutput,
  userId?: string,
  runId?: string
): Promise<RouterVerificationResult> {
  // For low confidence, default to THINK mode (safest)
  const openai = getOpenAIClient()

  const prompt = `You are a router verification agent. The router has low confidence.

Original Router Decision:
- Mode: ${routerOutput.mode}
- Confidence: ${routerOutput.confidence.mode} (LOW)
- User Message: "${message}"

CRITICAL RULE: When confidence is low, default to THINK mode unless VERY confident about execution.

Return JSON:
{
  "verified": boolean,
  "verifiedMode": "THINK" | "PREPARE" | "EXECUTE",
  "confidence": 0.0-1.0,
  "reasoning": "Why this mode is correct",
  "misrouteDetected": boolean,
  "shouldDowngrade": boolean
}`

  try {
    const result = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a router verification agent. When confidence is low, default to THINK mode for safety.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.2,
      max_tokens: 300,
    })

    const verification = JSON.parse(result.choices[0]?.message?.content || '{}')
    const verifiedMode = verification.verifiedMode || (routerOutput.mode === 'EXECUTE' ? 'THINK' : routerOutput.mode)
    const misrouteDetected = verifiedMode !== routerOutput.mode

    if (misrouteDetected && userId) {
      await logMisroute(userId, message, routerOutput, verifiedMode, verification.misrouteReason)
    }

    return {
      verified: verification.verified !== false,
      originalMode: routerOutput.mode,
      verifiedMode,
      confidence: verification.confidence || routerOutput.confidence.mode,
      reasoning: verification.reasoning || 'Low confidence - defaulting to safe mode',
      misrouteDetected,
      shouldDowngrade: misrouteDetected && routerOutput.mode === 'EXECUTE',
    }
  } catch (error) {
    console.warn('Low confidence verification failed:', error)
    // On error, default to THINK if original was EXECUTE
    const safeMode = routerOutput.mode === 'EXECUTE' ? 'THINK' : routerOutput.mode
    return {
      verified: false,
      originalMode: routerOutput.mode,
      verifiedMode: safeMode,
      confidence: 0.5,
      reasoning: 'Verification failed, defaulting to safe mode',
      misrouteDetected: safeMode !== routerOutput.mode,
      shouldDowngrade: safeMode !== routerOutput.mode,
    }
  }
}

/**
 * Check if message has execution keywords
 */
function hasExecutionKeywords(message: string): boolean {
  const executionKeywords = [
    'send', 'post', 'schedule', 'book', 'create', 'update', 'delete',
    'apply', 'submit', 'publish', 'share', 'invite', 'message',
    'email', 'call', 'text', 'dm', 'tweet', 'publish',
  ]
  const lowerMessage = message.toLowerCase()
  return executionKeywords.some(kw => lowerMessage.includes(kw))
}

/**
 * Log misroute for analysis and learning
 */
async function logMisroute(
  userId: string,
  message: string,
  originalRouting: RouterOutput,
  correctedMode: 'THINK' | 'PREPARE' | 'EXECUTE',
  reason?: string
): Promise<void> {
  try {
    const supabase = await createClient()
    await supabase.from('router_misroutes').insert({
      user_id: userId,
      message,
      original_mode: originalRouting.mode,
      corrected_mode: correctedMode,
      original_confidence: originalRouting.confidence.mode,
      domain: originalRouting.domain,
      actionability: originalRouting.actionability,
      reason,
      created_at: new Date().toISOString(),
    })
  } catch (error) {
    console.warn('Failed to log misroute:', error)
  }
}

/**
 * Log router audit for all routing decisions
 */
export async function logRouterAudit(
  message: string,
  routerOutput: RouterOutput,
  userId?: string,
  verificationResult?: RouterVerificationResult,
  runId?: string,
  additionalData?: {
    qualityCheck?: { passed: boolean; shouldDowngrade: boolean; reason?: string }
    neverInferCheck?: { requiresClarification: boolean; question?: string }
  }
): Promise<void> {
  if (!userId) {
    return // Skip logging if no user ID
  }

  try {
    const supabase = await createClient()
    await supabase.from('router_audit_log').insert({
      user_id: userId,
      message,
      routed_mode: routerOutput.mode,
      verified_mode: verificationResult?.verifiedMode || routerOutput.mode,
      confidence: routerOutput.confidence.mode,
      domain: routerOutput.domain,
      actionability: routerOutput.actionability,
      verified: verificationResult?.verified || false,
      misroute_detected: verificationResult?.misrouteDetected || false,
      run_id: runId || null,
      created_at: new Date().toISOString(),
    })
  } catch (error) {
    console.warn('Failed to log router audit:', error)
  }
}

/**
 * Get misroute statistics for a user
 */
export async function getMisrouteStats(userId: string): Promise<{
  totalMisroutes: number
  thinkToExecute: number
  executeToThink: number
  byDomain: Record<string, number>
}> {
  try {
    const supabase = await createClient()
    const { data } = await supabase
      .from('router_misroutes')
      .select('*')
      .eq('user_id', userId)

    if (!data) {
      return { totalMisroutes: 0, thinkToExecute: 0, executeToThink: 0, byDomain: {} }
    }

    const thinkToExecute = data.filter(
      m => m.original_mode === 'THINK' && m.corrected_mode === 'EXECUTE'
    ).length
    const executeToThink = data.filter(
      m => m.original_mode === 'EXECUTE' && m.corrected_mode === 'THINK'
    ).length

    const byDomain: Record<string, number> = {}
    data.forEach(m => {
      byDomain[m.domain] = (byDomain[m.domain] || 0) + 1
    })

    return {
      totalMisroutes: data.length,
      thinkToExecute,
      executeToThink,
      byDomain,
    }
  } catch (error) {
    console.warn('Failed to get misroute stats:', error)
    return { totalMisroutes: 0, thinkToExecute: 0, executeToThink: 0, byDomain: {} }
  }
}
