/**
 * Autonomy Modes
 * 
 * PHASE 6 — AUTONOMY MODES
 * 
 * Expose explicit autonomy modes:
 * - Advise: Only provide advice, never execute
 * - Prepare: Generate plans, never execute
 * - Execute with me: Execute with approval for each step
 * - Execute for me: Execute autonomously within safety bounds
 * 
 * Defaults must be safe (Advise for new users).
 */

import { createClient } from '@/lib/supabase/server'
import { IntelligenceMode } from './intelligence-modes'
import { RouterOutput } from './router'

export type AutonomyMode = 
  | 'advise'           // Only provide advice, never execute
  | 'prepare'          // Generate plans, never execute
  | 'execute_with_me'  // Execute with approval for each step
  | 'execute_for_me'   // Execute autonomously within safety bounds

export interface AutonomyModeConfig {
  mode: AutonomyMode
  description: string
  allowsExecution: boolean
  requiresApproval: boolean
  approvalLevel: 'none' | 'per_step' | 'per_action' | 'per_plan'
  defaultRiskTolerance: 'low' | 'medium' | 'high'
  maxAutoApprovalConfidence: number // 0-1, confidence threshold for auto-approval
}

export const AUTONOMY_MODE_CONFIGS: Record<AutonomyMode, AutonomyModeConfig> = {
  advise: {
    mode: 'advise',
    description: 'I\'ll provide advice and suggestions, but won\'t execute anything.',
    allowsExecution: false,
    requiresApproval: false,
    approvalLevel: 'none',
    defaultRiskTolerance: 'low',
    maxAutoApprovalConfidence: 0.0, // Never auto-approve
  },
  prepare: {
    mode: 'prepare',
    description: 'I\'ll create plans and strategies, but won\'t execute them.',
    allowsExecution: false,
    requiresApproval: false,
    approvalLevel: 'per_plan', // Show plan for approval before any execution
    defaultRiskTolerance: 'low',
    maxAutoApprovalConfidence: 0.0, // Never auto-approve
  },
  execute_with_me: {
    mode: 'execute_with_me',
    description: 'I\'ll execute actions, but I\'ll ask for your approval before each step.',
    allowsExecution: true,
    requiresApproval: true,
    approvalLevel: 'per_step', // Approve each step
    defaultRiskTolerance: 'medium',
    maxAutoApprovalConfidence: 0.85, // High confidence required for auto-approval
  },
  execute_for_me: {
    mode: 'execute_for_me',
    description: 'I\'ll execute actions autonomously within safety bounds. I\'ll only ask if something is risky or unclear.',
    allowsExecution: true,
    requiresApproval: false, // Only for risky/unclear actions
    approvalLevel: 'per_action', // Approve risky actions only
    defaultRiskTolerance: 'medium',
    maxAutoApprovalConfidence: 0.75, // Lower threshold for auto-approval
  },
}

/**
 * Get user's autonomy mode preference (with safe default)
 */
export async function getUserAutonomyMode(userId: string): Promise<AutonomyMode> {
  const supabase = await createClient()

  try {
    const { data, error } = await supabase
      .from('user_autonomy_preferences')
      .select('autonomy_mode')
      .eq('user_id', userId)
      .single()

    if (error || !data) {
      // Safe default: Advise mode for new users
      return 'advise'
    }

    return data.autonomy_mode || 'advise'
  } catch (error) {
    console.warn('Failed to get user autonomy mode:', error)
    return 'advise' // Safe default
  }
}

/**
 * Set user's autonomy mode preference
 */
export async function setUserAutonomyMode(
  userId: string,
  mode: AutonomyMode
): Promise<void> {
  const supabase = await createClient()

  try {
    await supabase.from('user_autonomy_preferences').upsert({
      user_id: userId,
      autonomy_mode: mode,
      updated_at: new Date().toISOString(),
    })
  } catch (error) {
    console.warn('Failed to set user autonomy mode:', error)
  }
}

/**
 * Get autonomy mode config
 */
export function getAutonomyModeConfig(mode: AutonomyMode): AutonomyModeConfig {
  return AUTONOMY_MODE_CONFIGS[mode]
}

/**
 * Determine if execution is allowed based on autonomy mode
 */
export function isExecutionAllowed(
  autonomyMode: AutonomyMode,
  routerOutput: RouterOutput
): boolean {
  const config = getAutonomyModeConfig(autonomyMode)
  
  if (!config.allowsExecution) {
    return false
  }

  // Even in execute modes, check confidence threshold
  if (routerOutput.confidence.mode < config.maxAutoApprovalConfidence) {
    return false
  }

  return true
}

/**
 * Determine if approval is required based on autonomy mode
 */
export function isApprovalRequired(
  autonomyMode: AutonomyMode,
  routerOutput: RouterOutput,
  riskLevel: 'low' | 'medium' | 'high'
): boolean {
  const config = getAutonomyModeConfig(autonomyMode)

  if (!config.requiresApproval) {
    // Still require approval for high-risk actions even in execute_for_me
    if (autonomyMode === 'execute_for_me' && riskLevel === 'high') {
      return true
    }
    return false
  }

  // Check approval level
  switch (config.approvalLevel) {
    case 'none':
      return false
    case 'per_plan':
      return true // Always require plan approval
    case 'per_step':
      return true // Always require step approval
    case 'per_action':
      // Only require approval for risky actions
      return riskLevel === 'high' || routerOutput.confidence.mode < config.maxAutoApprovalConfidence
    default:
      return true
  }
}

/**
 * Adapt router output based on autonomy mode
 */
export function adaptRouterOutputForAutonomy(
  routerOutput: RouterOutput,
  autonomyMode: AutonomyMode
): RouterOutput {
  const config = getAutonomyModeConfig(autonomyMode)

  // If autonomy mode doesn't allow execution, downgrade to PREPARE or THINK
  if (!config.allowsExecution) {
    if (routerOutput.mode === 'EXECUTE') {
      return {
        ...routerOutput,
        mode: 'PREPARE',
        requiresClarification: false,
        reasoning: {
          mode: `Autonomy mode "${autonomyMode}" does not allow execution. Downgraded to PREPARE.`,
          domain: routerOutput.reasoning.domain,
          actionability: routerOutput.reasoning.actionability,
        },
      }
    }
  }

  // Adjust risk tolerance based on autonomy mode
  // Note: RouterOutput doesn't have riskLevel, check domain instead
  // CRITICAL: Don't require clarification for PREPARE mode - it's just planning, not execution
  if (config.defaultRiskTolerance === 'low' && routerOutput.mode !== 'PREPARE') {
    return {
      ...routerOutput,
      requiresClarification: true,
      clarificationQuestion: `This action may be high-risk. Are you sure you want to proceed in ${autonomyMode} mode?`,
      clarificationOptions: [
        { label: 'Yes, proceed', value: 'yes', explanation: 'Continue with execution' },
        { label: 'Change to safer mode', value: 'change_mode', explanation: 'Switch to a safer autonomy mode' },
        { label: 'Cancel', value: 'cancel', explanation: 'Cancel this action' },
      ],
    }
  }

  return routerOutput
}

/**
 * Get autonomy mode explanation for user
 */
export function getAutonomyModeExplanation(mode: AutonomyMode): string {
  return AUTONOMY_MODE_CONFIGS[mode].description
}

/**
 * Get available autonomy modes for user selection
 */
export function getAvailableAutonomyModes(): Array<{
  mode: AutonomyMode
  label: string
  description: string
  recommended: boolean
}> {
  return [
    {
      mode: 'advise',
      label: 'Advise',
      description: 'I\'ll provide advice and suggestions, but won\'t execute anything.',
      recommended: true, // Recommended for new users
    },
    {
      mode: 'prepare',
      label: 'Prepare',
      description: 'I\'ll create plans and strategies, but won\'t execute them.',
      recommended: false,
    },
    {
      mode: 'execute_with_me',
      label: 'Execute with me',
      description: 'I\'ll execute actions, but I\'ll ask for your approval before each step.',
      recommended: false,
    },
    {
      mode: 'execute_for_me',
      label: 'Execute for me',
      description: 'I\'ll execute actions autonomously within safety bounds.',
      recommended: false,
    },
  ]
}
