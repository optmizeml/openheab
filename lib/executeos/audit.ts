/**
 * Execution Audit System
 * Logs every action, decision, and outcome for enterprise trust
 */

import { createClient } from '@/lib/supabase/server'

export type AuditActionType = 
  | 'capability_executed'
  | 'capability_failed'
  | 'capability_blocked'
  | 'policy_decision'
  | 'cap_check'
  | 'approval_requested'
  | 'approval_granted'
  | 'approval_denied'
  | 'execution_paused'
  | 'execution_resumed'

export type RiskLevel = 'safe' | 'sensitive' | 'forbidden'

export interface AuditLog {
  goalId: string
  runId: string
  userId: string
  actionType: AuditActionType
  capability?: string
  decision?: string
  params?: Record<string, any>
  result?: Record<string, any>
  riskLevel?: RiskLevel
}

/**
 * Log an execution action
 */
export async function logExecutionAction(
  log: AuditLog
): Promise<void> {
  const supabase = await createClient()

  await supabase.from('execution_audit').insert({
    goal_id: log.goalId,
    run_id: log.runId,
    user_id: log.userId,
    action_type: log.actionType,
    capability: log.capability || null,
    decision: log.decision || null,
    params: log.params || null,
    result: log.result || null,
    risk_level: log.riskLevel || 'safe',
  })
}

/**
 * Get audit trail for a goal
 */
export async function getAuditTrail(
  goalId: string
): Promise<AuditLog[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('execution_audit')
    .select('*')
    .eq('goal_id', goalId)
    .order('created_at', { ascending: true })

  if (error || !data) {
    return []
  }

  return data.map((row: any) => ({
    goalId: row.goal_id,
    runId: row.run_id,
    userId: row.user_id,
    actionType: row.action_type as AuditActionType,
    capability: row.capability,
    decision: row.decision,
    params: row.params,
    result: row.result,
    riskLevel: row.risk_level as RiskLevel,
  }))
}

/**
 * Get audit trail for a user (all goals)
 */
export async function getUserAuditTrail(
  userId: string,
  limit: number = 100
): Promise<AuditLog[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('execution_audit')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error || !data) {
    return []
  }

  return data.map((row: any) => ({
    goalId: row.goal_id,
    runId: row.run_id,
    userId: row.user_id,
    actionType: row.action_type as AuditActionType,
    capability: row.capability,
    decision: row.decision,
    params: row.params,
    result: row.result,
    riskLevel: row.risk_level as RiskLevel,
  }))
}
