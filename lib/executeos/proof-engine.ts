/**
 * Proof Engine
 * 
 * Unified receipts across all capability classes.
 * Every task produces proof that it was handled.
 */

import { CapabilityResolution } from './capability-resolution'
import { OutcomeContract } from './outcome-contracts'
import { ExecutionEvent } from './engine'

export interface ProofSummary {
  handled: string[] // What was handled
  proof: string[] // Proof items
  next: string[] // 1-3 next actions
  // PHASE J: Trust, Proof & Transparency
  explanations?: Explanation[] // Why I did this
  confidence?: ConfidenceDisclosure // Confidence level
  uncertainties?: UncertaintyLabel[] // Honest uncertainty labels
  timeSaved?: TimeSavedMetrics // Time saved metrics
  // PHASE 3: Multimodal Proof Anchors
  proofAnchors?: ProofAnchor[] // Verifiable proof anchors for multimodal execution
}

export interface ProofAnchor {
  type: 'screenshot' | 'document' | 'video' | 'audio' | 'action_result' | 'dom_snapshot' | 'hash' | 'timestamp'
  value: string // Base64, URL, hash, or timestamp
  timestamp: string
  description: string
  metadata?: Record<string, any>
}

export interface Receipt {
  type: 'native' | 'assisted' | 'delegated' | 'cognitive'
  title: string
  description: string
  timestamp: string
  verifiableAnchors?: Array<{
    type: 'id' | 'link' | 'hash' | 'timestamp'
    label: string
    value: string
  }>
  artifacts?: Array<{
    name: string
    type: string
    content?: string
    location?: string
  }>
  actionPackets?: ActionPacket[] // For assisted
  payloads?: Payload[] // For delegated
  outputs?: string[] // For cognitive
  // PHASE J: Trust, Proof & Transparency
  explanations?: Explanation[] // Why I did this
  confidence?: ConfidenceDisclosure // Confidence level
  uncertainties?: UncertaintyLabel[] // Honest uncertainty labels
  timeSaved?: TimeSavedMetrics // Time saved metrics
  debugBundle?: DebugBundle // Debug information
}

export interface ActionPacket {
  title: string
  description: string
  steps: string[]
  links?: Array<{ label: string; url: string }>
  templates?: Array<{ name: string; content: string }>
  buttons?: Array<{ label: string; action: string }>
  copyReady?: Array<{
    label: string
    content: string
    pasteInstructions: string
  }>
}

export interface Payload {
  format: 'webhook' | 'zapier' | 'api_spec' | 'script' | 'instructions'
  content: string
  validationSteps?: string[]
  pasteInstructions?: string
  exactPasteLocation?: string // "Paste here: [exact location]"
}

// PHASE J: Trust, Proof & Transparency Types

export interface Explanation {
  decision: string // What decision was made
  reasoning: string // Why this decision was made
  alternatives?: string[] // Alternatives considered
  context?: string // Context that influenced decision
}

export interface ConfidenceDisclosure {
  level: 'high' | 'medium' | 'low' | 'uncertain' // Overall confidence level
  score: number // 0.0 - 1.0
  factors: ConfidenceFactor[] // Factors affecting confidence
  honestLanguage: string // Human-readable confidence statement
}

export interface ConfidenceFactor {
  factor: string // What affects confidence
  impact: 'positive' | 'negative' | 'neutral' // Impact on confidence
  reason: string // Why this factor matters
}

export interface UncertaintyLabel {
  claim: string // What claim is uncertain
  level: 'low' | 'medium' | 'high' // Uncertainty level
  reason: string // Why this is uncertain
  whatWeKnow: string[] // What we do know
  whatWeDontKnow: string[] // What we don't know
}

export interface TimeSavedMetrics {
  estimatedManualTime: number // Minutes
  actualTime: number // Minutes
  timeSaved: number // Minutes
  efficiencyGain: number // Percentage
  breakdown?: {
    planning: number
    execution: number
    verification: number
  }
}

export interface DebugBundle {
  requestId: string
  timestamp: string
  mode: string
  domain: string
  routerOutput?: any
  decisions: DecisionLog[]
  modelCalls: ModelCallLog[]
  errors?: ErrorLog[]
  performance: PerformanceMetrics
}

export interface DecisionLog {
  timestamp: string
  decision: string
  reasoning: string
  alternatives: string[]
  chosen: string
}

export interface ModelCallLog {
  timestamp: string
  model: string
  prompt: string
  response: string
  tokens: number
  duration: number
}

export interface ErrorLog {
  timestamp: string
  error: string
  context: string
  recovered: boolean
}

export interface PerformanceMetrics {
  totalDuration: number // Milliseconds
  routerDuration: number
  planningDuration: number
  executionDuration: number
  verificationDuration: number
}

/**
 * Generate proof summary for any task (PHASE J: Enhanced with trust features)
 */
export function generateProofSummary(
  intentText: string,
  capabilityResolution: CapabilityResolution,
  outcomeContract: OutcomeContract,
  events?: ExecutionEvent[],
  options?: {
    explanations?: Explanation[]
    confidence?: ConfidenceDisclosure
    uncertainties?: UncertaintyLabel[]
    timeSaved?: TimeSavedMetrics
    proofAnchors?: ProofAnchor[] // PHASE 3: Multimodal proof anchors
  }
): ProofSummary {
  const handled: string[] = []
  const proof: string[] = []
  const next: string[] = []

  // What was handled
  handled.push(outcomeContract.outcomeGoal)

  // Proof based on capability method
  switch (capabilityResolution.method) {
    case 'native':
      if (events) {
        const executionEvents = events.filter(e => 
          e.kind === 'result' || 
          e.kind === 'deliverable_created' ||
          e.kind === 'execution_completed'
        )
        proof.push(...executionEvents.map(e => e.message))
      }
      proof.push('Execution events logged')
      proof.push('Receipts generated')
      break

    case 'assisted':
      proof.push('Action packets provided')
      proof.push('Step-by-step guidance delivered')
      if (capabilityResolution.instructions) {
        proof.push('Instructions prepared')
      }
      next.push('Follow the provided steps')
      next.push('Confirm completion when done')
      break

    case 'delegated':
      proof.push('Instructions generated')
      proof.push('Payload prepared')
      if (capabilityResolution.payload) {
        proof.push('Payload format prepared')
      }
      next.push('Execute using provided instructions')
      next.push('Confirm when external system completes')
      break

    case 'cognitive':
      proof.push('Response generated')
      proof.push('Content delivered')
      if (outcomeContract.artifacts.length > 0) {
        proof.push(`${outcomeContract.artifacts.length} artifacts created`)
      }
      break
  }

  // Add artifacts to proof
  for (const artifact of outcomeContract.artifacts) {
    proof.push(`${artifact.name} (${artifact.type})`)
  }

  // Next actions based on completion method
  if (outcomeContract.completionMethod === 'user_verifiable') {
    if (next.length === 0) {
      next.push('Complete the provided steps')
      next.push('Confirm when done')
    }
  } else if (outcomeContract.completionMethod === 'third_party_verifiable') {
    if (next.length === 0) {
      next.push('Execute using provided instructions')
      next.push('System will verify completion')
    }
  }

  return {
    handled,
    proof,
    next: next.slice(0, 3), // Max 3 next actions
    // PHASE J: Trust features
    explanations: options?.explanations,
    confidence: options?.confidence,
    uncertainties: options?.uncertainties,
    timeSaved: options?.timeSaved,
    // PHASE 3: Multimodal proof anchors
    proofAnchors: options?.proofAnchors,
  }
}

/**
 * Generate receipt for native execution
 */
export function generateNativeReceipt(
  events: ExecutionEvent[],
  outcomeContract: OutcomeContract
): Receipt {
  const executionEvents = events.filter(e => 
    e.kind === 'result' || 
    e.kind === 'deliverable_created' ||
    e.kind === 'execution_completed'
  )

  return {
    type: 'native',
    title: 'Execution Complete',
    description: outcomeContract.outcomeGoal,
    timestamp: new Date().toISOString(),
    artifacts: outcomeContract.artifacts.map(a => ({
      name: a.name,
      type: a.type,
      content: a.content,
      location: a.location,
    })),
  }
}

/**
 * Generate receipt for assisted execution
 */
export function generateAssistedReceipt(
  capabilityResolution: CapabilityResolution,
  outcomeContract: OutcomeContract
): Receipt {
  const actionPackets: ActionPacket[] = []

  // Extract steps from instructions if available
  if (capabilityResolution.instructions) {
    // Parse instructions into steps (simple line-by-line for now)
    const instructionLines = capabilityResolution.instructions.split('\n').filter(line => line.trim())
    const copyReady: Array<{ label: string; content: string; pasteInstructions: string }> = []
    
    for (let i = 0; i < instructionLines.length; i++) {
      const step = instructionLines[i]
      copyReady.push({
        label: `Step ${i + 1}`,
        content: step,
        pasteInstructions: `Copy step ${i + 1} and paste it into your task management system`,
      })
    }

    actionPackets.push({
      title: 'Step-by-Step Guide',
      description: 'Follow these steps to complete the task',
      steps: instructionLines,
      copyReady,
    })
  }

  return {
    type: 'assisted',
    title: 'Action Packets Ready',
    description: outcomeContract.outcomeGoal,
    timestamp: new Date().toISOString(),
    verifiableAnchors: [{
      type: 'timestamp',
      label: 'Generated Timestamp',
      value: new Date().toISOString(),
    }],
    artifacts: outcomeContract.artifacts.map(a => ({
      name: a.name,
      type: a.type,
      content: a.content,
    })),
    actionPackets,
  }
}

/**
 * Generate receipt for delegated execution
 */
export function generateDelegatedReceipt(
  capabilityResolution: CapabilityResolution,
  outcomeContract: OutcomeContract
): Receipt {
  const payloads: Payload[] = []

  if (capabilityResolution.payload) {
    // Determine format from payload structure
    const payloadFormat = typeof capabilityResolution.payload === 'string' ? 'json' : 'object'
    let exactPasteLocation = 'Paste into your integration system'
    
    payloads.push({
      format: 'api_spec' as const, // Use api_spec as default format
      content: typeof capabilityResolution.payload === 'string' 
        ? capabilityResolution.payload 
        : JSON.stringify(capabilityResolution.payload, null, 2),
      validationSteps: ['Validate payload format', 'Test connection', 'Verify execution'],
      pasteInstructions: `Paste this into your integration system`,
      exactPasteLocation,
    })
  } else if (capabilityResolution.instructions) {
    // Use instructions as payload
    payloads.push({
      format: 'instructions' as const,
      content: capabilityResolution.instructions,
      validationSteps: ['Review instructions', 'Execute steps', 'Verify completion'],
      pasteInstructions: 'Use these instructions to complete the task',
      exactPasteLocation: 'Follow the instructions step by step',
    })
  }

  return {
    type: 'delegated',
    title: 'Delegation Package Ready',
    description: outcomeContract.outcomeGoal,
    timestamp: new Date().toISOString(),
    verifiableAnchors: [{
      type: 'timestamp',
      label: 'Generated Timestamp',
      value: new Date().toISOString(),
    }],
    payloads,
  }
}

/**
 * Generate receipt for cognitive execution
 */
export function generateCognitiveReceipt(
  capabilityResolution: CapabilityResolution,
  outcomeContract: OutcomeContract
): Receipt {
  return {
    type: 'cognitive',
    title: 'Response Delivered',
    description: outcomeContract.outcomeGoal,
    timestamp: new Date().toISOString(),
    artifacts: outcomeContract.artifacts.map(a => ({
      name: a.name,
      type: a.type,
      content: a.content,
    })),
    outputs: capabilityResolution.instructions
      ? [capabilityResolution.instructions]
      : [],
  }
}

/**
 * Format proof summary as user-friendly message (PHASE J: Enhanced with trust features)
 */
export function formatProofSummaryMessage(summary: ProofSummary): string {
  // Calm, confident language - no "Here's what I did" explanations
  let message = ''
  if (summary.handled.length > 0) {
    message += summary.handled.map(item => `• ${item}`).join('\n')
  }

  if (summary.proof.length > 0) {
    if (message) message += '\n\n'
    message += summary.proof.map(item => `• ${item}`).join('\n')
  }

  if (summary.next.length > 0) {
    if (message) message += '\n\n'
    message += `Next: ${summary.next.map(item => item).join(', ')}`
  }

  // Explanations removed - system doesn't explain itself (per product vision)

  // PHASE J: Add confidence disclosure
  if (summary.confidence) {
    message += `\n**Confidence**: ${summary.confidence.honestLanguage}\n`
    if (summary.confidence.factors.length > 0) {
      message += 'Factors affecting confidence:\n'
      for (const factor of summary.confidence.factors) {
        const impactEmoji = factor.impact === 'positive' ? '✓' : factor.impact === 'negative' ? '⚠' : '•'
        message += `${impactEmoji} ${factor.factor}: ${factor.reason}\n`
      }
    }
  }

  // PHASE J: Add uncertainty labels
  if (summary.uncertainties && summary.uncertainties.length > 0) {
    message += '\n**Uncertainties:**\n'
    for (const uncertainty of summary.uncertainties) {
      message += `• **${uncertainty.claim}** (${uncertainty.level} uncertainty)\n`
      message += `  Why: ${uncertainty.reason}\n`
      if (uncertainty.whatWeKnow.length > 0) {
        message += `  What we know: ${uncertainty.whatWeKnow.join(', ')}\n`
      }
      if (uncertainty.whatWeDontKnow.length > 0) {
        message += `  What we don't know: ${uncertainty.whatWeDontKnow.join(', ')}\n`
      }
    }
  }

  // PHASE J: Add time saved metrics
  if (summary.timeSaved) {
    message += `\n**Time Saved**: ${summary.timeSaved.timeSaved} minutes (${summary.timeSaved.efficiencyGain}% faster than manual)\n`
    if (summary.timeSaved.breakdown) {
      message += `Breakdown: Planning ${summary.timeSaved.breakdown.planning}m, Execution ${summary.timeSaved.breakdown.execution}m, Verification ${summary.timeSaved.breakdown.verification}m\n`
    }
  }

  return message
}

/**
 * Generate "Why I did this" explanations (PHASE J)
 */
export function generateExplanations(
  decisions: Array<{ decision: string; reasoning: string; alternatives?: string[] }>,
  context?: string
): Explanation[] {
  return decisions.map(d => ({
    decision: d.decision,
    reasoning: d.reasoning,
    alternatives: d.alternatives,
    context,
  }))
}

/**
 * Generate confidence disclosure (PHASE J)
 */
export function generateConfidenceDisclosure(
  score: number,
  factors: Array<{ factor: string; impact: 'positive' | 'negative' | 'neutral'; reason: string }>
): ConfidenceDisclosure {
  let level: 'high' | 'medium' | 'low' | 'uncertain'
  let honestLanguage: string

  if (score >= 0.8) {
    level = 'high'
    honestLanguage = 'I\'m confident this will work as expected.'
  } else if (score >= 0.6) {
    level = 'medium'
    honestLanguage = 'I\'m reasonably confident, but there may be some edge cases.'
  } else if (score >= 0.4) {
    level = 'low'
    honestLanguage = 'I\'m less confident than usual. You may want to verify the results.'
  } else {
    level = 'uncertain'
    honestLanguage = 'I\'m uncertain about this. Please review carefully.'
  }

  return {
    level,
    score,
    factors,
    honestLanguage,
  }
}

/**
 * Generate uncertainty labels (PHASE J)
 */
export function generateUncertaintyLabels(
  uncertainClaims: Array<{
    claim: string
    level: 'low' | 'medium' | 'high'
    reason: string
    whatWeKnow: string[]
    whatWeDontKnow: string[]
  }>
): UncertaintyLabel[] {
  return uncertainClaims
}

/**
 * Calculate time saved metrics (PHASE J)
 */
export function calculateTimeSaved(
  estimatedManualTime: number,
  actualTime: number,
  breakdown?: { planning: number; execution: number; verification: number }
): TimeSavedMetrics {
  const timeSaved = estimatedManualTime - actualTime
  const efficiencyGain = estimatedManualTime > 0 
    ? Math.round((timeSaved / estimatedManualTime) * 100)
    : 0

  return {
    estimatedManualTime,
    actualTime,
    timeSaved,
    efficiencyGain,
    breakdown,
  }
}

/**
 * Generate debug bundle (PHASE J)
 */
export function generateDebugBundle(
  requestId: string,
  mode: string,
  domain: string,
  routerOutput?: any,
  decisions?: DecisionLog[],
  modelCalls?: ModelCallLog[],
  errors?: ErrorLog[],
  performance?: PerformanceMetrics
): DebugBundle {
  return {
    requestId,
    timestamp: new Date().toISOString(),
    mode,
    domain,
    routerOutput,
    decisions: decisions || [],
    modelCalls: modelCalls || [],
    errors: errors || [],
    performance: performance || {
      totalDuration: 0,
      routerDuration: 0,
      planningDuration: 0,
      executionDuration: 0,
      verificationDuration: 0,
    },
  }
}
