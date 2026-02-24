/**
 * Type Adapters - Convert legacy types to canonical types
 * 
 * These adapters handle type drift and ensure all code uses canonical types.
 * They are defensive and NEVER invent execution permission.
 */

import type {
  Mode,
  Confidence,
  Reasoning,
  RiskLevel,
  Domain,
  RouterOutputCanonical,
  EventKindCanonical,
  PlanStepCanonical,
  ExecutionPlanCanonical,
  Clarification,
  ExecutionMetadata,
  RiskMetadata,
} from './canonical'

/**
 * Convert unknown mode to canonical Mode
 * Defaults to THINK if uncertain
 */
export function toCanonicalMode(x: unknown): Mode {
  if (typeof x !== 'string') return 'THINK'
  
  const upper = x.toUpperCase()
  if (upper === 'THINK' || upper === 'PREPARE' || upper === 'EXECUTE' || upper === 'CLARIFY' || upper === 'EXPLORE') {
    return upper as Mode
  }
  
  // Map legacy names
  if (upper === 'INTELLIGENCE_MODE_THINK' || upper === 'INTENT_MODE_THINK') return 'THINK'
  if (upper === 'INTELLIGENCE_MODE_PREPARE' || upper === 'INTENT_MODE_PREPARE') return 'PREPARE'
  if (upper === 'INTELLIGENCE_MODE_EXECUTE' || upper === 'INTENT_MODE_EXECUTE') return 'EXECUTE'
  if (upper === 'INTELLIGENCE_MODE_EXPLORE' || upper === 'INTENT_MODE_EXPLORE') return 'EXPLORE'
  
  return 'THINK' // Safe default
}

/**
 * Convert unknown confidence to canonical Confidence
 */
export function toCanonicalConfidence(x: unknown): Confidence {
  // If it's already a Confidence object
  if (x && typeof x === 'object' && 'score' in x) {
    const conf = x as any
    return {
      score: typeof conf.score === 'number' ? Math.max(0, Math.min(1, conf.score)) : 0.5,
      reasons: Array.isArray(conf.reasons) ? conf.reasons : [],
      model: conf.model,
    }
  }
  
  // If it's a number (legacy format)
  if (typeof x === 'number') {
    return {
      score: Math.max(0, Math.min(1, x)),
      reasons: [],
    }
  }
  
  // If it's an object with mode/domain/actionability (legacy RouterOutput confidence)
  if (x && typeof x === 'object' && ('mode' in x || 'domain' in x || 'actionability' in x)) {
    const conf = x as any
    const modeScore = typeof conf.mode === 'number' ? conf.mode : 0.5
    const domainScore = typeof conf.domain === 'number' ? conf.domain : 0.5
    const actionabilityScore = typeof conf.actionability === 'number' ? conf.actionability : 0.5
    const avgScore = (modeScore + domainScore + actionabilityScore) / 3
    
    return {
      score: avgScore,
      reasons: [
        `Mode confidence: ${(modeScore * 100).toFixed(0)}%`,
        `Domain confidence: ${(domainScore * 100).toFixed(0)}%`,
        `Actionability confidence: ${(actionabilityScore * 100).toFixed(0)}%`,
      ],
    }
  }
  
  // Default
  return {
    score: 0.5,
    reasons: ['Confidence unknown'],
  }
}

/**
 * Convert unknown reasoning to canonical Reasoning
 */
export function toCanonicalReasoning(x: unknown): Reasoning | undefined {
  if (!x) return undefined
  
  // If it's already a Reasoning object
  if (typeof x === 'object' && 'short' in x) {
    const r = x as any
    return {
      short: typeof r.short === 'string' ? r.short : String(r.short || ''),
      bullets: Array.isArray(r.bullets) ? r.bullets : undefined,
    }
  }
  
  // If it's a string (legacy format)
  if (typeof x === 'string') {
    return {
      short: x,
    }
  }
  
  // If it's an array of strings (legacy format)
  if (Array.isArray(x)) {
    return {
      short: x[0] || 'Reasoning provided',
      bullets: x.length > 1 ? x.slice(1) : undefined,
    }
  }
  
  // If it's an object with mode/domain/actionability (legacy RouterOutput reasoning)
  if (typeof x === 'object' && ('mode' in x || 'domain' in x || 'actionability' in x)) {
    const r = x as any
    const parts: string[] = []
    if (r.mode) parts.push(`Mode: ${r.mode}`)
    if (r.domain) parts.push(`Domain: ${r.domain}`)
    if (r.actionability) parts.push(`Actionability: ${r.actionability}`)
    
    return {
      short: parts.join('; ') || 'Routing determined',
      bullets: parts.length > 1 ? parts : undefined,
    }
  }
  
  return undefined
}

/**
 * Convert unknown domain to canonical Domain
 */
export function toCanonicalDomain(x: unknown): Domain {
  if (typeof x !== 'string') return 'other'
  
  const validDomains: Domain[] = [
    'sales', 'admin', 'recruiting', 'client_acquisition', 'content',
    'personal', 'work', 'school', 'home', 'life', 'business',
    'research', 'ops', 'job', 'other'
  ]
  
  if (validDomains.includes(x as Domain)) {
    return x as Domain
  }
  
  // Map legacy names
  const mappings: Record<string, Domain> = {
    'low_risk_general': 'other',
    'general': 'other',
    'outreach': 'client_acquisition',
  }
  
  return mappings[x] || 'other'
}

/**
 * Convert unknown risk level to canonical RiskLevel
 */
export function toCanonicalRiskLevel(x: unknown): RiskLevel {
  if (typeof x !== 'string') return 'low'
  
  const upper = x.toLowerCase()
  if (upper === 'low' || upper === 'medium' || upper === 'high' || upper === 'critical') {
    return upper as RiskLevel
  }
  
  return 'low' // Safe default
}

/**
 * Convert RouterOutput (any shape) to canonical RouterOutputCanonical
 * This is the MAIN adapter that handles all legacy RouterOutput shapes
 */
export function toCanonicalRouterOutput(x: unknown): RouterOutputCanonical {
  if (!x || typeof x !== 'object') {
    // Return safe default - THINK mode with clarification required
    return {
      mode: 'THINK',
      domain: 'other',
      confidence: { score: 0.5, reasons: ['Router output invalid'] },
      needsClarification: true,
    }
  }
  
  const router = x as any
  
  // Extract mode: when requiresClarification is true and mode is THINK, surface as CLARIFY
  const rawMode = toCanonicalMode(router.mode)
  const mode =
    rawMode === 'THINK' && router.requiresClarification === true ? ('CLARIFY' as Mode) : rawMode
  
  // Extract domain
  const domain = toCanonicalDomain(router.domain)
  
  // Extract confidence
  const confidence = toCanonicalConfidence(router.confidence)
  
  // Extract reasoning
  const reasoning = toCanonicalReasoning(router.reasoning)
  
  // Extract clarification
  let clarification: Clarification | undefined
  if (router.requiresClarification || router.clarificationQuestion) {
    const chips = router.clarificationOptions || router.clarificationChips || []
    clarification = {
      question: router.clarificationQuestion || 'I need clarification',
      chips: chips.map((chip: any) => {
        if (typeof chip === 'string') {
          return { label: chip, value: chip }
        }
        if (typeof chip === 'object' && chip.label && chip.value) {
          return {
            label: chip.label,
            value: chip.value,
            explanation: chip.explanation,
          }
        }
        return { label: String(chip), value: String(chip) }
      }),
    }
  }
  
  // Extract risk metadata
  let risk: RiskMetadata | undefined
  if (router.riskLevel || router.risk) {
    const riskLevel = router.riskLevel || router.risk?.level || 'low'
    risk = {
      level: toCanonicalRiskLevel(riskLevel),
      reasons: router.risk?.reasons || [],
    }
  }
  
  // Extract execution metadata
  let execution: ExecutionMetadata | undefined
  const executionLikelihood = router.executionLikelihood ?? router.execution?.likelihood
  const executionAllowed = router.executionAllowed ?? router.execution?.allowed ?? (mode === 'EXECUTE')
  
  if (executionLikelihood !== undefined || executionAllowed !== undefined || mode === 'EXECUTE') {
    execution = {
      allowed: executionAllowed,
      likelihood: executionLikelihood !== undefined ? executionLikelihood : (mode === 'EXECUTE' ? 0.9 : 0),
      blockers: router.execution?.blockers || [],
    }
  }
  
  // Extract intent metadata
  let intent: { verbs?: string[]; targets?: string[] } | undefined
  if (router.intent) {
    intent = {
      verbs: router.intent.verbs,
      targets: router.intent.targets,
    }
  }
  
  return {
    mode,
    domain,
    confidence,
    needsClarification: router.requiresClarification || !!clarification || false,
    clarification,
    risk,
    execution,
    intent,
    reasoning,
  }
}

/**
 * Convert unknown event kind to canonical EventKindCanonical
 */
export function toCanonicalEventKind(x: unknown): EventKindCanonical {
  if (typeof x !== 'string') return 'info'
  
  const validKinds: EventKindCanonical[] = [
    'action', 'result', 'error', 'metric', 'info', 'warning',
    'intent_received', 'intent_receipt', 'plan_preview', 'first_draft', 'plan_generated', 'plan_step_created', 'plan_step_started', 'step_contract',
    'plan_step_completed', 'plan_step_simulated', 'plan_step_failed',
    'integration_required', 'user_input_requested', 'execution_preview', 'execution_paused',
    'plan_mismatch', 'execution_resumed', 'execution_completed', 'deliverable_created',
    'upgrade_required', 'rate_limited', 'cap_reached',
    'leads_imported', 'leads_deduped', 'lead_search_started', 'lead_found',
    'leads_sourced', 'step_paused', 'assisted_execute_ready',
    'browser_operator_ready', 'business_profile_created', 'icp_defined',
    'acquisition_strategy_selected', 'leads_filtered', 'leads_qualified_for_outreach',
    'outreach_started', 'escalation_triggered', 'escalation_channel_selected',
    'lead_qualified', 'deal_closed', 'capacity_reached', 'acquisition_paused',
    'acquisition_resumed', 'strategy_optimized', 'responsibility_created',
    'state_transitioned', 'stop_condition_met', 'negative_intelligence_triggered',
    'outcome_verified', 'NEEDS_USER_ACTION',
  ]
  
  if (validKinds.includes(x as EventKindCanonical)) {
    return x as EventKindCanonical
  }
  
  return 'info' // Safe default
}

/**
 * Map canonical event kind to DB event kind
 * DB constraint only allows a subset of event kinds
 * For unsupported kinds, map to closest supported kind
 */
export function eventKindToDbKind(kind: EventKindCanonical): string {
  // DB constraint allows these kinds (from migration 015_user_plans.sql)
  const dbAllowedKinds = new Set([
    'action', 'result', 'error', 'metric', 'info', 'warning',
    'intent_received', 'plan_generated', 'plan_step_started', 'plan_step_completed',
    'plan_step_simulated', 'integration_required', 'user_input_requested',
    'execution_paused', 'execution_resumed', 'execution_completed',
    'deliverable_created',
    'upgrade_required', 'rate_limited', 'cap_reached',
  ])
  
  // If kind is allowed in DB, use it directly
  if (dbAllowedKinds.has(kind)) {
    return kind
  }
  
  // Map unsupported kinds to closest supported kind
  const mapping: Record<string, string> = {
    'plan_step_created': 'plan_generated',
    'step_contract': 'plan_step_started',
    'plan_step_failed': 'error',
    'leads_imported': 'result',
    'leads_deduped': 'result',
    'lead_search_started': 'action',
    'lead_found': 'result',
    'leads_sourced': 'result',
    'step_paused': 'execution_paused',
    'plan_mismatch': 'execution_paused',
    'execution_preview': 'info',
    'intent_receipt': 'intent_received',
    'assisted_execute_ready': 'info',
    'browser_operator_ready': 'info',
    'business_profile_created': 'result',
    'icp_defined': 'result',
    'acquisition_strategy_selected': 'result',
    'leads_filtered': 'result',
    'leads_qualified_for_outreach': 'result',
    'outreach_started': 'action',
    'escalation_triggered': 'warning',
    'escalation_channel_selected': 'info',
    'lead_qualified': 'result',
    'deal_closed': 'result',
    'capacity_reached': 'cap_reached',
    'acquisition_paused': 'execution_paused',
    'acquisition_resumed': 'execution_resumed',
    'strategy_optimized': 'result',
    'responsibility_created': 'result',
    'state_transitioned': 'info',
    'stop_condition_met': 'result',
    'negative_intelligence_triggered': 'warning',
    'outcome_verified': 'result',
    'NEEDS_USER_ACTION': 'user_input_requested',
    'STEP_SKIPPED_IDEMPOTENT': 'info',
  }
  
  return mapping[kind] || 'info' // Safe default
}

/**
 * Map DB event kind back to canonical event kind
 * This is used when reading events from the database
 */
export function dbKindToEventKind(dbKind: string): EventKindCanonical {
  return toCanonicalEventKind(dbKind)
}

/**
 * Convert plan step (any shape) to canonical PlanStepCanonical
 */
export function toCanonicalPlanStep(x: unknown): PlanStepCanonical {
  if (!x || typeof x !== 'object') {
    throw new Error('Invalid plan step')
  }
  
  const step = x as any
  
  // Determine kind
  let kind: PlanStepCanonical['kind'] = 'external_action'
  if (step.kind) {
    if (step.kind === 'cognitive' || step.kind === 'research' || step.kind === 'external_action') {
      kind = step.kind
    }
  } else if (step.requiredCapabilities) {
    const caps = Array.isArray(step.requiredCapabilities) ? step.requiredCapabilities : []
    if (caps.some((c: string) => c.includes('research') || c.includes('search'))) {
      kind = 'research'
    } else if (caps.some((c: string) => c.includes('think') || c.includes('generate'))) {
      kind = 'cognitive'
    }
  }
  
  // Extract risk
  const risk = toCanonicalRiskLevel(step.riskLevel || step.risk || 'low')
  
  // Extract requires approval
  const requiresApproval = step.requiresApproval ?? step.requiresApproval ?? (risk === 'high' || risk === 'critical')
  
  const firstCap = step.requiredCapabilities?.[0]
  const isOpenWorld = firstCap === 'OPEN_WORLD' || (!firstCap && (step.description || step.title))
  const action = step.action || (firstCap ? {
    type: firstCap,
    payload: isOpenWorld ? { actionDescription: step.description || step.title || '' } : (step.metadata || {}),
  } : (step.description || step.title ? { type: 'OPEN_WORLD', payload: { actionDescription: step.description || step.title || '' } } : undefined))

  return {
    id: step.id || `step_${Date.now()}`,
    title: step.title || step.description || 'Untitled step',
    description: step.description,
    kind,
    risk,
    requiresApproval,
    integration: step.requiredIntegrations?.[0] || step.integration,
    action,
    dependencies: step.dependencies,
    estimatedDuration: step.estimatedDuration,
  }
}

/**
 * Convert execution plan (any shape) to canonical ExecutionPlanCanonical
 */
export function toCanonicalPlan(x: unknown): ExecutionPlanCanonical {
  if (!x || typeof x !== 'object') {
    return { steps: [] }
  }
  
  const plan = x as any
  
  const steps = Array.isArray(plan.steps) 
    ? plan.steps.map((step: unknown) => {
        try {
          return toCanonicalPlanStep(step)
        } catch {
          return null
        }
      }).filter((s: PlanStepCanonical | null): s is PlanStepCanonical => s !== null)
    : []
  
  return {
    steps,
    estimatedTotalDuration: plan.estimatedTotalDuration,
    requiredIntegrations: plan.requiredIntegrations || [],
    canExecuteFully: plan.canExecuteFully ?? true,
    simulationCount: plan.simulationCount ?? 0,
  }
}
