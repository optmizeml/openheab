/**
 * FINOPS ENTERPRISE SUITE - Approval Routing
 * 
 * PHASE 3: Delegated authority and approval routing
 */

import { createClient } from '@/lib/supabase/server'

export type ApprovalRole = 'owner' | 'admin' | 'operator' | 'viewer'

export interface ApprovalContext {
  organizationId: string
  actionType: string
  amount?: number
  riskLevel?: 'low' | 'medium' | 'high' | 'critical'
  userId: string
}

export interface RoutingDecision {
  routeToRole: ApprovalRole
  escalationHours?: number
  reason: string
}

/**
 * Determine approval routing for an action
 */
export async function routeApproval(context: ApprovalContext): Promise<RoutingDecision> {
  const supabase = await createClient()

  // Get routing rules for org
  const { data: rules } = await supabase
    .from('approval_routing_rules')
    .select('*')
    .eq('organization_id', context.organizationId)
    .eq('enabled', true)
    .order('created_at', { ascending: false })

  if (!rules || rules.length === 0) {
    // Default: route to owner
    return {
      routeToRole: 'owner',
      reason: 'No routing rules configured - defaulting to owner',
    }
  }

  // Check amount threshold rules first
  if (context.amount !== undefined) {
    const amountRule = rules.find(
      r => r.rule_type === 'amount_threshold' && context.amount! >= r.threshold_value
    )

    if (amountRule) {
      return {
        routeToRole: amountRule.route_to_role as ApprovalRole,
        escalationHours: amountRule.escalation_hours,
        reason: `Amount ${context.amount} exceeds threshold ${amountRule.threshold_value}`,
      }
    }
  }

  // Check risk level rules
  if (context.riskLevel) {
    const riskRule = rules.find(
      r => r.rule_type === 'risk_level' && r.threshold_value === context.riskLevel
    )

    if (riskRule) {
      return {
        routeToRole: riskRule.route_to_role as ApprovalRole,
        escalationHours: riskRule.escalation_hours,
        reason: `Risk level ${context.riskLevel} requires ${riskRule.route_to_role} approval`,
      }
    }
  }

  // Default: route to operator for low-risk, owner for high-risk
  if (context.riskLevel === 'low' || context.riskLevel === 'medium') {
    return {
      routeToRole: 'operator',
      escalationHours: 24,
      reason: 'Low/medium risk - routing to operator',
    }
  }

  return {
    routeToRole: 'owner',
    escalationHours: 12,
    reason: 'High risk - routing to owner',
  }
}

/**
 * Get users with a specific role in org
 */
export async function getUsersByRole(
  organizationId: string,
  role: ApprovalRole
): Promise<Array<{ userId: string; email?: string }>> {
  const supabase = await createClient()

  const { data: members } = await supabase
    .from('organization_members')
    .select('user_id, users!inner(email)')
    .eq('organization_id', organizationId)
    .eq('role', role)

  if (!members) {
    return []
  }

  return members.map(m => ({
    userId: m.user_id,
    email: (m.users as any)?.email,
  }))
}

/**
 * Check if action needs escalation
 */
export async function checkEscalation(
  organizationId: string,
  actionId: string,
  createdAt: Date
): Promise<{ needsEscalation: boolean; escalatedTo?: ApprovalRole }> {
  const supabase = await createClient()

  // Get action details
  const { data: action } = await supabase
    .from('execution_runs')
    .select('status, metadata')
    .eq('id', actionId)
    .single()

  if (!action || action.status !== 'needs_you') {
    return { needsEscalation: false }
  }

  // Get routing decision from metadata
  const routing = action.metadata?.routing as RoutingDecision | undefined
  if (!routing) {
    return { needsEscalation: false }
  }

  // Check if escalation time has passed
  const hoursSinceCreation = (Date.now() - createdAt.getTime()) / (1000 * 60 * 60)
  const escalationHours = routing.escalationHours || 24

  if (hoursSinceCreation >= escalationHours) {
    // Escalate to next level
    const escalatedRole: ApprovalRole = routing.routeToRole === 'operator' ? 'admin' : 'owner'

    return {
      needsEscalation: true,
      escalatedTo: escalatedRole,
    }
  }

  return { needsEscalation: false }
}
