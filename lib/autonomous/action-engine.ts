/**
 * AUTONOMOUS OPERATOR CORE — LAYER 2: ACTION ENGINE (MULTI-PATH EXECUTION)
 * Replace single playbook with: for strategy in strategies → attempt → if progress continue else next strategy.
 */

import { createClient } from '@/lib/supabase/server'
import type { ActionPlan, ActionStrategy, ActionStrategyType, ProgressSignal, ProgressSignalType } from './types'
import { checkPolicyBeforeEscalation } from './policy-integration'

const STRATEGY_ORDER: ActionStrategyType[] = [
  'direct_navigation',
  'historical_path',
  'settings_search',
  'site_search',
  'url_guess',
  'support_contact',
]

export type AttemptOutcome = 'progress' | 'no_progress' | 'blocked'

export interface ActionPlanInput {
  runId: string
  goalId?: string
  responsibilityId?: string
  persistentCaseId?: string
  goal: string
  expectedStateChange: Record<string, unknown>
  reversible: boolean
  strategyHints?: ActionStrategyType[]
}

/**
 * Generate ActionPlan with strategies and verification methods
 */
export async function generateActionPlan(input: ActionPlanInput): Promise<ActionPlan> {
  const supabase = await createClient()

  const strategyTypes = input.strategyHints?.length
    ? input.strategyHints
    : STRATEGY_ORDER
  const strategies: ActionStrategy[] = strategyTypes.map((type, i) => ({
    type,
    steps: [],
    priority: i,
  }))

  const verificationMethods = [
    'interface_state',
    'confirmation_message',
    'future_state_check',
  ]
  if (input.expectedStateChange?.documentProof) verificationMethods.push('document_proof')
  if (input.expectedStateChange?.emailReceived) verificationMethods.push('email_received')

  const { data } = await supabase
    .from('action_plans')
    .insert({
      run_id: input.runId,
      goal_id: input.goalId ?? null,
      responsibility_id: input.responsibilityId ?? null,
      persistent_case_id: input.persistentCaseId ?? null,
      goal: input.goal,
      expected_state_change: input.expectedStateChange,
      reversible: input.reversible,
      strategies,
      verification_methods: verificationMethods,
      fallback_tree: [],
      progress_signals: [],
      max_hops: 5,
    })
    .select()
    .single()

  if (!data) throw new Error('Failed to create action plan')
  return mapActionPlan(data)
}

/**
 * Get action plan for run
 */
export async function getActionPlanByRunId(runId: string): Promise<ActionPlan | null> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('action_plans')
    .select('*')
    .eq('run_id', runId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single()
  if (!data) return null
  return mapActionPlan(data)
}

/**
 * Execution algorithm: try strategies in order until progress
 */
export function selectNextStrategy(
  plan: ActionPlan,
  attemptedStrategyTypes: string[]
): ActionStrategy | null {
  const remaining = plan.strategies.filter((s) => !attemptedStrategyTypes.includes(s.type))
  remaining.sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99))
  return remaining[0] ?? null
}

/**
 * Update plan fallback tree when a strategy fails
 */
export async function recordStrategyAttempt(
  planId: string,
  strategyType: string,
  outcome: AttemptOutcome,
  details: Record<string, unknown>
): Promise<void> {
  const supabase = await createClient()
  const { data: plan } = await supabase
    .from('action_plans')
    .select('fallback_tree')
    .eq('id', planId)
    .single()
  const tree = (plan?.fallback_tree as unknown[]) || []
  tree.push({ strategyType, outcome, details, at: new Date().toISOString() })
  await supabase
    .from('action_plans')
    .update({ fallback_tree: tree.slice(-100), updated_at: new Date().toISOString() })
    .eq('id', planId)
}

/**
 * Record progress signal for strategy loop (url_match, section_detected, element_confidence, confirmation_token)
 */
export async function recordProgressSignal(
  planId: string,
  type: ProgressSignalType,
  value: unknown
): Promise<void> {
  const supabase = await createClient()
  const { data: plan } = await supabase
    .from('action_plans')
    .select('progress_signals')
    .eq('id', planId)
    .single()
  const signals: ProgressSignal[] = (plan?.progress_signals as ProgressSignal[]) ?? []
  signals.push({ type, value, at: new Date().toISOString() })
  await supabase
    .from('action_plans')
    .update({ progress_signals: signals.slice(-200), updated_at: new Date().toISOString() })
    .eq('id', planId)
}

/**
 * No progress after maxHops → caller should switch strategy.
 */
export function shouldSwitchStrategy(
  plan: ActionPlan,
  _attemptedStrategyTypes: string[],
  hopsWithoutProgress: number
): boolean {
  return hopsWithoutProgress >= plan.maxHops
}

/**
 * If all strategies exhausted and policy allows support_contact → escalate; else keep case open with scheduled retry.
 */
export async function handleAllStrategiesFailed(
  persistentCaseId: string | undefined,
  _planId: string
): Promise<'escalate' | 'scheduled_retry'> {
  if (!persistentCaseId) return 'scheduled_retry'
  const { getPersistentCase } = await import('./recovery-engine')
  const caseRecord = await getPersistentCase(persistentCaseId)
  if (!caseRecord) return 'scheduled_retry'
  const allowed = await checkPolicyBeforeEscalation(caseRecord, 'support_contact')
  return allowed ? 'escalate' : 'scheduled_retry'
}

function mapActionPlan(row: any): ActionPlan {
  return {
    id: row.id,
    runId: row.run_id,
    goalId: row.goal_id,
    responsibilityId: row.responsibility_id,
    persistentCaseId: row.persistent_case_id,
    goal: row.goal,
    expectedStateChange: row.expected_state_change ?? {},
    reversible: row.reversible,
    strategies: row.strategies ?? [],
    verificationMethods: row.verification_methods ?? [],
    fallbackTree: row.fallback_tree ?? [],
    progressSignals: row.progress_signals ?? [],
    maxHops: row.max_hops ?? 5,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}
