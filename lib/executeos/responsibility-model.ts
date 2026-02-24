/**
 * Universal Responsibility Model
 * Core abstraction for handling ANY responsibility across all domains
 * 
 * This is NOT a goal. This is a RESPONSIBILITY that the system owns.
 */

import { createClient } from '@/lib/supabase/server'

export type ResponsibilityDomain = 'business' | 'work' | 'school' | 'home' | 'life' | 'admin'
export type ResponsibilityState = 'pre_validation' | 'under_converting' | 'overloaded' | 'blocked' | 'stable' | 'scaling' | 'complete'
export type ResponsibilityCadence = 'once' | 'daily' | 'weekly' | 'monthly' | 'forever'

export interface ResponsibilityConstraints {
  budget?: number
  time?: string
  risk?: 'low' | 'medium' | 'high'
  platforms?: string[]
  [key: string]: any
}

export interface ResponsibilityRules {
  do?: string[]
  dont?: string[]
  requireApproval?: string[]
  [key: string]: any
}

export interface ResponsibilityEscalation {
  triggers?: string[] // e.g., ['no_reply_after_3_days', 'conversion_rate_below_5%']
  actions?: string[] // e.g., ['switch_channel', 'change_messaging', 'pause']
}

export interface ResponsibilityMemory {
  whatWorked?: any
  whatFailed?: any
  preferences?: any
  [key: string]: any
}

export interface ResponsibilityStopConditions {
  success?: string[] // e.g., ['10_clients_acquired', 'pipeline_full']
  failure?: string[] // e.g., ['conversion_rate_below_1%', 'cost_exceeds_budget']
  harm?: string[] // e.g., ['reputation_damage', 'legal_risk']
}

export interface StrategyObject {
  approach: string
  assumptions: Record<string, any>
  successThresholds: Record<string, any>
  failureThresholds: Record<string, any>
  replacementStrategies: string[]
}

export interface Responsibility {
  id?: string
  userId: string
  goalId?: string // Links to existing goal if migrated
  outcome: string // What should be achieved
  domain: ResponsibilityDomain
  archetype?: string
  constraints: ResponsibilityConstraints
  rules: ResponsibilityRules
  cadence: ResponsibilityCadence
  escalation: ResponsibilityEscalation
  memory: ResponsibilityMemory
  stopConditions: ResponsibilityStopConditions
  state: ResponsibilityState
  strategy: StrategyObject
  pausedAt?: string
  completedAt?: string
}

/**
 * Create a Responsibility from a goal
 * Maps existing goals to the universal Responsibility model
 */
export async function createResponsibilityFromGoal(
  goalId: string,
  userId: string,
  goalType: string,
  input: any,
  intentText: string
): Promise<Responsibility> {
  const supabase = await createClient()

  // Classify domain and archetype
  const classification = await classifyContext(intentText, goalType, input)
  
  // Determine outcome from intent
  const outcome = extractOutcome(intentText, goalType, input)
  
  // Extract constraints from input
  const constraints: ResponsibilityConstraints = {
    budget: input.budget,
    time: input.time,
    risk: input.riskTolerance || 'medium',
    platforms: input.platforms,
  }
  
  // Extract rules (can be enhanced with LLM or user input)
  const rules: ResponsibilityRules = {
    do: [],
    dont: [],
    requireApproval: ['high_risk_actions', 'irreversible_actions'],
  }
  
  // Determine escalation based on domain
  const escalation: ResponsibilityEscalation = determineEscalation(classification.domain, goalType)
  
  // Get existing memory if available
  const memory: ResponsibilityMemory = await getExistingMemory(userId, goalType)
  
  // Determine stop conditions
  const stopConditions: ResponsibilityStopConditions = determineStopConditions(classification.domain, goalType, input)
  
  // Determine initial state
  const state: ResponsibilityState = 'pre_validation'
  
  // Create strategy object
  const strategy: StrategyObject = await createStrategyObject(classification, goalType, input)
  
  // Create responsibility record
  const { data: responsibility, error } = await supabase
    .from('responsibilities')
    .insert({
      user_id: userId,
      goal_id: goalId,
      outcome,
      domain: classification.domain,
      archetype: classification.archetype,
      constraints_json: constraints,
      rules_json: rules,
      cadence: input.recurrence || input.alwaysKeepDone ? (input.alwaysKeepDone ? 'forever' : input.recurrence || 'once') : 'once',
      escalation_json: escalation,
      memory_json: memory,
      stop_conditions_json: stopConditions,
      state,
      strategy_json: strategy,
    })
    .select()
    .single()

  if (error) {
    throw new Error(`Failed to create responsibility: ${error.message}`)
  }

  // Record context classification
  await supabase
    .from('context_classifications')
    .insert({
      responsibility_id: responsibility.id,
      intent_text: intentText,
      detected_domain: classification.domain,
      detected_archetype: classification.archetype,
      confidence: classification.confidence,
      reasoning: classification.reasoning,
    })

  // Record initial state transition
  await supabase
    .from('state_transitions')
    .insert({
      responsibility_id: responsibility.id,
      from_state: null,
      to_state: state,
      trigger_event: 'responsibility_created',
      data_json: { goalType, intentText },
    })

  return {
    id: responsibility.id,
    userId,
    goalId,
    outcome,
    domain: responsibility.domain as ResponsibilityDomain,
    archetype: responsibility.archetype || undefined,
    constraints: responsibility.constraints_json as ResponsibilityConstraints,
    rules: responsibility.rules_json as ResponsibilityRules,
    cadence: responsibility.cadence as ResponsibilityCadence,
    escalation: responsibility.escalation_json as ResponsibilityEscalation,
    memory: responsibility.memory_json as ResponsibilityMemory,
    stopConditions: responsibility.stop_conditions_json as ResponsibilityStopConditions,
    state: responsibility.state as ResponsibilityState,
    strategy: responsibility.strategy_json as StrategyObject,
    pausedAt: responsibility.paused_at || undefined,
    completedAt: responsibility.completed_at || undefined,
  }
}

/**
 * Classify context: domain and archetype
 */
async function classifyContext(
  intentText: string,
  goalType: string,
  input: any
): Promise<{ domain: ResponsibilityDomain; archetype?: string; confidence: number; reasoning: string }> {
  const text = intentText.toLowerCase()
  
  // Domain classification
  let domain: ResponsibilityDomain = 'business'
  let archetype: string | undefined
  let confidence = 0.7
  let reasoning = ''

  // Business domain
  if (goalType === 'GET_CLIENTS' || text.includes('client') || text.includes('customer') || text.includes('revenue') || text.includes('sales')) {
    domain = 'business'
    if (text.includes('service') || text.includes('consulting')) {
      archetype = 'service_business'
    } else if (text.includes('product') || text.includes('ecommerce')) {
      archetype = 'ecommerce'
    } else if (text.includes('saas') || text.includes('software')) {
      archetype = 'saas'
    } else {
      archetype = 'business'
    }
    confidence = 0.9
    reasoning = 'Business-related intent detected'
  }
  // Work domain
  else if (goalType === 'APPLY_JOBS' || text.includes('job') || text.includes('apply') || text.includes('resume') || text.includes('career')) {
    domain = 'work'
    archetype = 'job_seeker'
    confidence = 0.9
    reasoning = 'Work/career-related intent detected'
  }
  // School domain
  else if (text.includes('homework') || text.includes('assignment') || text.includes('study') || text.includes('exam') || text.includes('class')) {
    domain = 'school'
    archetype = 'student'
    confidence = 0.8
    reasoning = 'School/academic intent detected'
  }
  // Home domain
  else if (text.includes('home') || text.includes('house') || text.includes('maintenance') || text.includes('repair') || text.includes('cleaning')) {
    domain = 'home'
    archetype = 'homeowner'
    confidence = 0.8
    reasoning = 'Home-related intent detected'
  }
  // Life Admin domain
  else if (text.includes('bill') || text.includes('appointment') || text.includes('schedule') || text.includes('reminder') || text.includes('admin')) {
    domain = 'life'
    archetype = 'life_admin'
    confidence = 0.8
    reasoning = 'Life admin intent detected'
  }
  // Admin domain
  else if (text.includes('admin') || text.includes('organize') || text.includes('manage') || text.includes('coordinate')) {
    domain = 'admin'
    archetype = 'administrator'
    confidence = 0.7
    reasoning = 'Administrative intent detected'
  }
  // Default: business
  else {
    domain = 'business'
    archetype = 'business'
    confidence = 0.5
    reasoning = 'Default to business domain'
  }

  return { domain, archetype, confidence, reasoning }
}

/**
 * Extract outcome from intent
 */
function extractOutcome(intentText: string, goalType: string, input: any): string {
  // For fixed goals, use predefined outcomes
  if (goalType === 'GET_CLIENTS') {
    return `Acquire paying clients for ${input.offer || 'your service'}`
  }
  if (goalType === 'APPLY_JOBS') {
    return `Apply to ${input.roles || 'jobs'} and secure interviews`
  }
  if (goalType === 'RUN_SOCIAL') {
    return `Run social media for ${input.niche || 'your brand'} and grow engagement`
  }
  
  // For custom goals, extract from intent
  // Simple extraction: look for outcome keywords
  const outcomeKeywords = ['get', 'achieve', 'complete', 'finish', 'handle', 'manage', 'run', 'do']
  const words = intentText.toLowerCase().split(' ')
  
  // Find first outcome keyword and extract from there
  const outcomeIndex = words.findIndex(w => outcomeKeywords.some(kw => w.includes(kw)))
  if (outcomeIndex !== -1) {
    return intentText.substring(intentText.toLowerCase().indexOf(words[outcomeIndex]))
  }
  
  return intentText
}

/**
 * Determine escalation based on domain
 */
function determineEscalation(domain: ResponsibilityDomain, goalType: string): ResponsibilityEscalation {
  const escalation: ResponsibilityEscalation = {
    triggers: [],
    actions: [],
  }

  if (domain === 'business' && goalType === 'GET_CLIENTS') {
    escalation.triggers = ['no_reply_after_3_days', 'conversion_rate_below_5%', 'no_leads_qualified']
    escalation.actions = ['switch_channel', 'change_messaging', 'adjust_icp']
  } else if (domain === 'work' && goalType === 'APPLY_JOBS') {
    escalation.triggers = ['no_response_after_1_week', 'application_rejection_rate_high']
    escalation.actions = ['improve_resume', 'adjust_target_roles', 'increase_application_volume']
  } else {
    // Generic escalation
    escalation.triggers = ['no_progress_after_1_week', 'failure_rate_high']
    escalation.actions = ['change_approach', 'request_user_input', 'pause']
  }

  return escalation
}

/**
 * Get existing memory for goal type
 */
async function getExistingMemory(userId: string, goalType: string): Promise<ResponsibilityMemory> {
  const supabase = await createClient()
  
  // Get from execution_memory table
  const { data: memory } = await supabase
    .from('execution_memory')
    .select('what_worked, what_failed, user_preferences')
    .eq('user_id', userId)
    .eq('goal_type', goalType)
    .order('updated_at', { ascending: false })
    .limit(1)
    .single()

  return {
    whatWorked: memory?.what_worked || {},
    whatFailed: memory?.what_failed || {},
    preferences: memory?.user_preferences || {},
  }
}

/**
 * Determine stop conditions
 */
function determineStopConditions(
  domain: ResponsibilityDomain,
  goalType: string,
  input: any
): ResponsibilityStopConditions {
  const stopConditions: ResponsibilityStopConditions = {
    success: [],
    failure: [],
    harm: [],
  }

  if (domain === 'business' && goalType === 'GET_CLIENTS') {
    stopConditions.success = [
      `pipeline_reaches_${input.capacity || 10}_clients`,
      'conversion_rate_above_10%',
    ]
    stopConditions.failure = [
      'conversion_rate_below_1%',
      'cost_exceeds_budget',
      'reputation_damage_detected',
    ]
    stopConditions.harm = [
      'spam_complaints',
      'legal_risk',
      'reputation_damage',
    ]
  } else if (domain === 'work' && goalType === 'APPLY_JOBS') {
    stopConditions.success = [
      'job_offer_received',
      'interview_rate_above_20%',
    ]
    stopConditions.failure = [
      'application_rejection_rate_above_95%',
      'no_responses_after_100_applications',
    ]
  } else {
    // Generic stop conditions
    stopConditions.success = ['outcome_achieved']
    stopConditions.failure = ['failure_rate_above_90%', 'cost_exceeds_budget']
    stopConditions.harm = ['harm_detected', 'legal_risk']
  }

  return stopConditions
}

/**
 * Create strategy object
 */
async function createStrategyObject(
  classification: { domain: ResponsibilityDomain; archetype?: string },
  goalType: string,
  input: any
): Promise<StrategyObject> {
  // For GET_CLIENTS, use existing acquisition strategy if available
  if (goalType === 'GET_CLIENTS') {
    // This will be linked from acquisition_strategies table
    return {
      approach: 'autonomous_revenue_engine',
      assumptions: {
        emailChannel: 'primary',
        multiChannel: 'escalation_enabled',
      },
      successThresholds: {
        replyRate: 0.05, // 5%
        conversionRate: 0.1, // 10%
      },
      failureThresholds: {
        replyRate: 0.01, // 1%
        conversionRate: 0.01, // 1%
      },
      replacementStrategies: ['switch_channel', 'change_messaging', 'adjust_icp'],
    }
  }

  // Generic strategy
  return {
    approach: 'execute_first',
    assumptions: {},
    successThresholds: {},
    failureThresholds: {},
    replacementStrategies: [],
  }
}

/**
 * Transition responsibility state
 */
export async function transitionResponsibilityState(
  responsibilityId: string,
  newState: ResponsibilityState,
  triggerEvent: string,
  data?: Record<string, any>
): Promise<void> {
  const supabase = await createClient()

  // Get current state
  const { data: responsibility } = await supabase
    .from('responsibilities')
    .select('state')
    .eq('id', responsibilityId)
    .single()

  if (!responsibility) {
    throw new Error('Responsibility not found')
  }

  const fromState = responsibility.state

  // Update state
  await supabase
    .from('responsibilities')
    .update({
      state: newState,
      updated_at: new Date().toISOString(),
    })
    .eq('id', responsibilityId)

  // Record transition
  await supabase
    .from('state_transitions')
    .insert({
      responsibility_id: responsibilityId,
      from_state: fromState,
      to_state: newState,
      trigger_event: triggerEvent,
      data_json: data || {},
    })
}

/**
 * Check stop conditions and update state if needed
 */
export async function checkStopConditions(responsibilityId: string): Promise<{
  shouldStop: boolean
  reason?: string
  type?: 'success' | 'failure' | 'harm'
}> {
  const supabase = await createClient()

  const { data: responsibility } = await supabase
    .from('responsibilities')
    .select('stop_conditions_json, state, outcome')
    .eq('id', responsibilityId)
    .single()

  if (!responsibility) {
    return { shouldStop: false }
  }

  const stopConditions = responsibility.stop_conditions_json as ResponsibilityStopConditions

  // Check success conditions (simplified - would need actual outcome verification)
  // Check failure conditions (simplified - would need actual metrics)
  // Check harm conditions (simplified - would need actual harm detection)

  // For now, return no stop (implementation pending)
  return { shouldStop: false }
}
