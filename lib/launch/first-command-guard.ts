/**
 * V8 — First Command Guarantee System
 * Guarantee ≥ 70% first command success for solo users
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'

export interface CompiledIntent {
  confidence?: number
  risk_level?: 'low' | 'medium' | 'high'
  requires_connector?: boolean
  action_family?: string
}

export interface FirstCommandGuardResult {
  allowed: boolean
  reason?: 'no_connectors' | 'low_confidence' | 'high_risk'
  action?: 'guided_setup' | 'clarification' | 'confirm_once'
  clarification_questions?: Array<{ question: string; options: string[] }>
}

/**
 * Detect if organization is new solo user
 */
export async function detectNewSoloUser(
  supabase: SupabaseClient,
  organizationId: string
): Promise<boolean> {
  const { data: org } = await supabase
    .from('organizations')
    .select('profile_type, created_at')
    .eq('id', organizationId)
    .maybeSingle()
  
  if (!org) return false
  
  const isSolo = (org.profile_type || 'solo') === 'solo'
  const createdDaysAgo = (Date.now() - new Date(org.created_at).getTime()) / (1000 * 60 * 60 * 24)
  
  return isSolo && createdDaysAgo < 7
}

/**
 * Detect if organization has no connectors
 */
export async function detectNoConnectors(
  supabase: SupabaseClient,
  organizationId: string
): Promise<boolean> {
  const service = createServiceClient()
  const { count } = await service
    .from('org_connections')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .eq('status', 'active')
  
  return (count ?? 0) === 0
}

/**
 * Detect low confidence intent
 */
export function detectLowConfidenceIntent(compiledIntent: CompiledIntent): boolean {
  const confidence = compiledIntent.confidence ?? 1.0
  return confidence < 0.7
}

/**
 * Detect high risk intent
 */
export function detectHighRiskIntent(compiledIntent: CompiledIntent): boolean {
  const riskLevel = compiledIntent.risk_level ?? 'low'
  return riskLevel === 'high'
}

/**
 * Guard first command for solo users
 */
export async function guardFirstCommand(
  supabase: SupabaseClient,
  organizationId: string,
  compiledIntent: CompiledIntent
): Promise<FirstCommandGuardResult> {
  const isNewSolo = await detectNewSoloUser(supabase, organizationId)
  if (!isNewSolo) {
    return { allowed: true }
  }
  
  // Check for no connectors
  const noConnectors = await detectNoConnectors(supabase, organizationId)
  if (noConnectors && compiledIntent.requires_connector) {
    return {
      allowed: false,
      reason: 'no_connectors',
      action: 'guided_setup',
    }
  }
  
  // Check for low confidence
  if (detectLowConfidenceIntent(compiledIntent)) {
    return {
      allowed: false,
      reason: 'low_confidence',
      action: 'clarification',
      clarification_questions: [
        {
          question: 'Which system should handle this?',
          options: ['Gmail', 'Slack', 'Stripe', 'Other'],
        },
        {
          question: 'When should this happen?',
          options: ['Now', 'Daily', 'Weekly', 'When needed'],
        },
      ],
    }
  }
  
  // Check for high risk
  if (detectHighRiskIntent(compiledIntent)) {
    return {
      allowed: false,
      reason: 'high_risk',
      action: 'confirm_once',
    }
  }
  
  return { allowed: true }
}

/**
 * Get first command success rate (rolling 7 days)
 */
export async function getFirstCommandSuccessRate(
  supabase: SupabaseClient,
  organizationId: string
): Promise<number> {
  const service = createServiceClient()
  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
  
  const { data: metrics } = await service
    .from('first_command_metrics')
    .select('success')
    .eq('org_id_hash', organizationId.substring(0, 16)) // Simplified hash
    .gte('created_at', cutoff)
  
  if (!metrics || metrics.length === 0) {
    return 1.0 // Default to 100% if no data
  }
  
  const successful = metrics.filter((m) => m.success).length
  return successful / metrics.length
}

/**
 * Check if first command success rate is below threshold
 */
export async function checkFirstCommandHealth(
  supabase: SupabaseClient,
  organizationId: string
): Promise<{ healthy: boolean; rate: number; alert?: string }> {
  const rate = await getFirstCommandSuccessRate(supabase, organizationId)
  const threshold = 0.6 // 60%
  
  if (rate < threshold) {
    return {
      healthy: false,
      rate,
      alert: `First command success rate (${(rate * 100).toFixed(1)}%) is below threshold (${(threshold * 100).toFixed(1)}%)`,
    }
  }
  
  return {
    healthy: true,
    rate,
  }
}
