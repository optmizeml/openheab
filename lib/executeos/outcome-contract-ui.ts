/**
 * PHASE 2: Outcome Contract UI Helpers
 * 
 * Utilities for displaying outcome contracts in the UI
 */

import type { OutcomeContract } from './outcome-contracts'

/**
 * Format "Done means:" message for UI display
 * Compact one-line summary of what "done" looks like
 */
export function formatDoneMeans(contract: OutcomeContract): string {
  return contract.outcomeGoal || 'Task completed'
}

/**
 * Format full outcome contract for UI display
 * Shows acceptance criteria, artifacts, and proof requirements
 */
export function formatOutcomeContractForUI(contract: OutcomeContract): {
  doneMeans: string
  acceptanceCriteria: string[]
  artifacts: Array<{ name: string; description: string }>
  estimatedCompletion: string
  proofRequirements: string[]
} {
  return {
    doneMeans: contract.outcomeGoal,
    acceptanceCriteria: contract.acceptanceCriteria || [],
    artifacts: contract.artifacts?.map(a => ({
      name: a.name,
      description: a.description,
    })) || [],
    estimatedCompletion: contract.estimatedCompletion || 'immediate',
    proofRequirements: contract.proofRequirements || [],
  }
}

/**
 * Check if outcome contract should be shown in UI
 * Show for PREPARE/EXECUTE, optional for THINK
 */
export function shouldShowOutcomeContract(
  mode: 'THINK' | 'PREPARE' | 'EXECUTE',
  contract?: OutcomeContract
): boolean {
  if (!contract) return false
  
  // Always show for PREPARE and EXECUTE
  if (mode === 'PREPARE' || mode === 'EXECUTE') {
    return true
  }
  
  // Optional for THINK - only show if it's a complex task
  if (mode === 'THINK') {
    // Show if there are multiple artifacts or acceptance criteria
    return (contract.artifacts?.length || 0) > 1 || (contract.acceptanceCriteria?.length || 0) > 3
  }
  
  return false
}
