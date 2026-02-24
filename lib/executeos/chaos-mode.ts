/**
 * User Chaos Mode
 * Phase 1: Real-User Simulation
 * 
 * Simulates unpredictable user behavior:
 * - Delayed approvals
 * - Ignored prompts
 * - Mid-execution STOP ALL
 * - Integration disconnect mid-run
 * - Repeated same instruction
 * - Contradictory instructions
 */

import { createClient } from '@/lib/supabase/server'
import { emitEvent } from './engine'

export interface ChaosModeConfig {
  enabled: boolean
  delayApprovalMs?: number // Delay before approving (simulates user delay)
  ignorePromptChance?: number // 0-1, chance to ignore a prompt
  stopAllMidExecutionChance?: number // 0-1, chance to trigger STOP ALL mid-execution
  disconnectIntegrationChance?: number // 0-1, chance to disconnect integration mid-run
  repeatInstructionChance?: number // 0-1, chance to repeat same instruction
  contradictoryInstructionChance?: number // 0-1, chance to send contradictory instruction
}

const DEFAULT_CONFIG: ChaosModeConfig = {
  enabled: false,
  delayApprovalMs: 5000, // 5 seconds
  ignorePromptChance: 0.1, // 10% chance
  stopAllMidExecutionChance: 0.05, // 5% chance
  disconnectIntegrationChance: 0.02, // 2% chance
  repeatInstructionChance: 0.15, // 15% chance
  contradictoryInstructionChance: 0.05, // 5% chance
}

let chaosConfig: ChaosModeConfig = DEFAULT_CONFIG

/**
 * Get chaos mode config (DEV ONLY)
 */
export function getChaosConfig(): ChaosModeConfig {
  if (process.env.NODE_ENV === 'production') {
    return { enabled: false }
  }
  return chaosConfig
}

/**
 * Set chaos mode config (DEV ONLY)
 */
export function setChaosConfig(config: Partial<ChaosModeConfig>): void {
  if (process.env.NODE_ENV === 'production') {
    return
  }
  chaosConfig = { ...chaosConfig, ...config }
}

/**
 * Simulate delayed approval (DEV ONLY)
 */
export async function simulateDelayedApproval(
  goalId: string,
  runId: string,
  stepId: string,
  delayMs: number = 5000
): Promise<void> {
  if (process.env.NODE_ENV === 'production' || !chaosConfig.enabled) {
    return
  }

  await emitEvent(runId, goalId, {
    kind: 'info',
    message: `[CHAOS MODE] Simulating delayed approval (${delayMs}ms delay)`,
    data: { stepId, chaosMode: true },
  })

  await new Promise(resolve => setTimeout(resolve, delayMs))
}

/**
 * Check if should ignore prompt (DEV ONLY)
 */
export function shouldIgnorePrompt(): boolean {
  if (process.env.NODE_ENV === 'production' || !chaosConfig.enabled) {
    return false
  }

  const chance = chaosConfig.ignorePromptChance || 0
  return Math.random() < chance
}

/**
 * Check if should trigger STOP ALL mid-execution (DEV ONLY)
 */
export function shouldTriggerStopAll(): boolean {
  if (process.env.NODE_ENV === 'production' || !chaosConfig.enabled) {
    return false
  }

  const chance = chaosConfig.stopAllMidExecutionChance || 0
  return Math.random() < chance
}

/**
 * Check if should disconnect integration (DEV ONLY)
 */
export function shouldDisconnectIntegration(): boolean {
  if (process.env.NODE_ENV === 'production' || !chaosConfig.enabled) {
    return false
  }

  const chance = chaosConfig.disconnectIntegrationChance || 0
  return Math.random() < chance
}

/**
 * Check if should repeat instruction (DEV ONLY)
 */
export function shouldRepeatInstruction(): boolean {
  if (process.env.NODE_ENV === 'production' || !chaosConfig.enabled) {
    return false
  }

  const chance = chaosConfig.repeatInstructionChance || 0
  return Math.random() < chance
}

/**
 * Check if should send contradictory instruction (DEV ONLY)
 */
export function shouldSendContradictoryInstruction(): boolean {
  if (process.env.NODE_ENV === 'production' || !chaosConfig.enabled) {
    return false
  }

  const chance = chaosConfig.contradictoryInstructionChance || 0
  return Math.random() < chance
}

/**
 * Simulate integration disconnect (DEV ONLY)
 */
export async function simulateIntegrationDisconnect(
  userId: string,
  provider: string
): Promise<void> {
  if (process.env.NODE_ENV === 'production' || !chaosConfig.enabled) {
    return
  }

  const supabase = await createClient()
  await supabase
    .from('oauth_connections')
    .update({ status: 'disconnected' })
    .eq('user_id', userId)
    .eq('provider', provider)

  // Reconnect after a delay (simulating user reconnecting)
  setTimeout(async () => {
    await supabase
      .from('oauth_connections')
      .update({ status: 'connected' })
      .eq('user_id', userId)
      .eq('provider', provider)
  }, 10000) // Reconnect after 10 seconds
}
