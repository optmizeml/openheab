/**
 * PHASE 1: Universal Task Completion Guarantee (UTCG)
 * 
 * Ensures EVERY user request gets a completion path:
 * - native → browser → assisted → delegated → cognitive
 * 
 * NO DEAD ENDS. Always returns a path forward.
 */

import { RouterOutputCanonical, Mode } from './types/canonical'
import { resolveCapability, CapabilityResolution } from './capability-resolution'
import { generateOutcomeContract, OutcomeContract } from './outcome-contracts'
import { connectorRegistry } from '@/lib/connectors/registry'
import { getDomainRouterMap } from './domain-router-map'

export interface UserContext {
  userId?: string
  executionEnabled: boolean
  autonomyMode?: 'advise' | 'prepare' | 'execute_with_me' | 'execute_for_me' | 'operate_continuously'
}

export interface ConversationTurn {
  message: string
  routerOutput: RouterOutputCanonical
  userId?: string
  runId?: string
}

export type CompletionPath = 'native' | 'browser' | 'assisted' | 'delegated' | 'cognitive'

export interface CompletionResult {
  mode: Mode
  outcomeContract: OutcomeContract
  completionPath: CompletionPath
  artifacts: Array<{
    type: 'file' | 'link' | 'copy_packet' | 'checklist' | 'spec'
    name: string
    content?: string
    location?: string
    instructions?: string
  }>
  nextActions: Array<{
    action: string
    description: string
    requiresUser?: boolean
  }>
  followThrough?: {
    schedule?: string // cron expression or relative time
    checkpoint?: string // when to check back
    monitor?: {
      type: 'kpi' | 'event' | 'poll'
      config: Record<string, any>
    }
  }
  proofRequirements: string[]
  estimatedTime?: string
}

/**
 * Complete any task - guarantees a completion path
 */
export async function completeTask(
  turn: ConversationTurn,
  ctx: UserContext
): Promise<CompletionResult> {
  const { message, routerOutput } = turn
  const { userId, executionEnabled } = ctx
  
  // Get domain-specific handling
  const domainMap = getDomainRouterMap()
  const domain = routerOutput.domain || 'other'
  const domainConfig = domainMap[domain] || domainMap['other']
  
  // Generate outcome contract
  // First resolve capability to get CapabilityResolution
  const capabilityResolution = userId 
    ? await resolveCapability(message, userId)
    : { method: 'cognitive' as const }
  
  // Convert RouterOutputCanonical to RouterOutput for generateOutcomeContract
  const routerOutputForContract = {
    mode: routerOutput.mode,
    domain: routerOutput.domain,
    actionability: (routerOutput as any).actionability || 'pure_content',
    requiresClarification: routerOutput.needsClarification || false,
    clarificationQuestion: (routerOutput as any).clarificationQuestion,
    clarificationOptions: (routerOutput as any).clarificationOptions,
  } as any
  
  const outcomeContract = await generateOutcomeContract(
    message,
    routerOutputForContract,
    capabilityResolution,
    userId
  )
  
  // Determine completion path
  const completionPath = await determineCompletionPath(
    routerOutput,
    message,
    userId,
    executionEnabled
  )
  
  // Generate artifacts based on path
  const artifacts = await generateArtifacts(
    completionPath,
    routerOutput,
    message,
    domainConfig,
    userId
  )
  
  // Generate next actions (max 3)
  const nextActions = await generateNextActions(
    completionPath,
    routerOutput,
    message,
    artifacts,
    userId
  )
  
  // Generate follow-through if needed
  const followThrough = await generateFollowThrough(
    routerOutput,
    outcomeContract,
    completionPath,
    userId
  )
  
  // Get proof requirements
  const proofRequirements = getProofRequirements(completionPath, domainConfig)
  
  // Estimate time
  const estimatedTime = estimateCompletionTime(completionPath, artifacts.length)
  
  return {
    mode: routerOutput.mode,
    outcomeContract,
    completionPath,
    artifacts,
    nextActions: nextActions.slice(0, 3), // Max 3
    followThrough,
    proofRequirements,
    estimatedTime,
  }
}

/**
 * Determine completion path (no dead ends)
 */
async function determineCompletionPath(
  routerOutput: RouterOutputCanonical,
  message: string,
  userId?: string,
  executionEnabled: boolean = false
): Promise<CompletionPath> {
  // If THINK mode, always cognitive
  if (routerOutput.mode === 'THINK') {
    return 'cognitive'
  }
  
  // If PREPARE mode, check if we can plan execution
  if (routerOutput.mode === 'PREPARE') {
    // Check if native connector available
    if (!userId) {
      return 'assisted' // No user, can't check connectors
    }
    const capability = await resolveCapability(message, userId)
    if (capability.method === 'native' && capability.connector) {
      return 'native'
    }
    // Otherwise, assisted (plan + steps)
    return 'assisted'
  }
  
  // EXECUTE mode: try native → browser → assisted → delegated → cognitive
  if (routerOutput.mode === 'EXECUTE') {
    // Try native first
    if (!userId) {
      return 'assisted' // No user, can't check connectors
    }
    
    const capability = await resolveCapability(message, userId)
    
    if (capability.method === 'native' && capability.connector) {
      // Check if connector is connected
      const connector = connectorRegistry.get(capability.connector)
      if (connector) {
        const health = await connector.healthCheck(userId)
        if (health.healthy) {
          return 'native'
        }
      }
    }
    
    // Try browser operator
    if (capability.method === 'browser') {
      const browserConnector = connectorRegistry.getBrowserConnector()
      if (userId) {
        const health = await browserConnector.healthCheck(userId)
        if (health.healthy) {
          return 'browser'
        }
      }
      // Browser not connected → assisted
      return 'assisted'
    }
    
    // Try assisted
    if (capability.method === 'assisted') {
      return 'assisted'
    }
    
    // Try delegated
    if (capability.method === 'delegated') {
      return 'delegated'
    }
    
    // Try human delegation as fallback
    if (userId) {
      try {
        const { findHumansForTask } = await import('./human-delegation-enhanced')
        const humans = await findHumansForTask(message, userId, routerOutput.domain)
        if (humans.length > 0) {
          return 'delegated' // Human delegation available
        }
      } catch (error) {
        console.warn('Human delegation check failed:', error)
      }
    }
    
    // Fallback to cognitive (shouldn't happen, but guarantee)
    return 'cognitive'
  }
  
  // Default fallback - try human delegation first
  if (userId) {
    try {
      const { findHumansForTask } = await import('./human-delegation-enhanced')
      const humans = await findHumansForTask(message, userId, routerOutput.domain)
      if (humans.length > 0) {
        return 'delegated'
      }
    } catch (error) {
      console.warn('Human delegation check failed:', error)
    }
  }
  
  return 'cognitive'
}

/**
 * Generate artifacts based on completion path
 */
async function generateArtifacts(
  path: CompletionPath,
  routerOutput: RouterOutputCanonical,
  message: string,
  domainConfig: any,
  userId?: string
): Promise<CompletionResult['artifacts']> {
  const artifacts: CompletionResult['artifacts'] = []
  
  switch (path) {
    case 'native':
      // Native execution produces links/IDs
      artifacts.push({
        type: 'link',
        name: 'Execution Result',
        location: 'Will be provided after execution',
      })
      break
      
    case 'browser':
      // Browser execution produces screenshots/URLs
      artifacts.push({
        type: 'link',
        name: 'Browser Action Result',
        location: 'Will be provided after browser execution',
      })
      break
      
    case 'assisted':
      // Assisted produces copy packets and checklists
      artifacts.push({
        type: 'copy_packet',
        name: 'Ready-to-paste content',
        content: 'Will be generated based on task',
        instructions: 'Copy and paste into target application',
      })
      artifacts.push({
        type: 'checklist',
        name: 'Step-by-step checklist',
        content: 'Will be generated based on task',
      })
      break
      
    case 'delegated':
      // Delegated produces specs/webhooks
      artifacts.push({
        type: 'spec',
        name: 'API Specification',
        content: 'Will be generated based on task',
        instructions: 'Use this spec to implement the integration',
      })
      break
      
    case 'cognitive':
      // Cognitive produces content files
      artifacts.push({
        type: 'file',
        name: 'Generated Content',
        content: 'Will be generated based on task',
      })
      break
  }
  
  return artifacts
}

/**
 * Generate next actions (max 3)
 */
async function generateNextActions(
  path: CompletionPath,
  routerOutput: RouterOutputCanonical,
  message: string,
  artifacts: CompletionResult['artifacts'],
  userId?: string
): Promise<CompletionResult['nextActions']> {
  const actions: CompletionResult['nextActions'] = []
  
  switch (path) {
    case 'native':
      actions.push({
        action: 'execute',
        description: 'Execute via native connector',
      })
      break
      
    case 'browser':
      actions.push({
        action: 'connect_browser',
        description: 'Connect browser operator extension',
        requiresUser: true,
      })
      actions.push({
        action: 'execute_browser',
        description: 'Execute via browser operator',
      })
      break
      
    case 'assisted':
      actions.push({
        action: 'copy_content',
        description: 'Copy ready-to-paste content',
        requiresUser: true,
      })
      actions.push({
        action: 'follow_checklist',
        description: 'Follow step-by-step checklist',
        requiresUser: true,
      })
      break
      
    case 'delegated':
      actions.push({
        action: 'implement_spec',
        description: 'Implement API specification',
        requiresUser: true,
      })
      break
      
    case 'cognitive':
      actions.push({
        action: 'review_content',
        description: 'Review generated content',
        requiresUser: true,
      })
      break
  }
  
  return actions
}

/**
 * Generate follow-through if needed
 */
async function generateFollowThrough(
  routerOutput: RouterOutputCanonical,
  outcomeContract: OutcomeContract,
  path: CompletionPath,
  userId?: string
): Promise<CompletionResult['followThrough']> {
  // If outcome contract requires verification
  if (outcomeContract.completionMethod === 'system_verifiable' || outcomeContract.completionMethod === 'third_party_verifiable') {
    return {
      checkpoint: 'after_execution',
      monitor: {
        type: 'poll',
        config: {
          interval: 300, // 5 minutes
          maxAttempts: 12, // 1 hour
        },
      },
    }
  }
  
  // Check if this is an ongoing responsibility based on outcome goal
  const isOngoing = outcomeContract.outcomeGoal.toLowerCase().includes('ongoing') ||
                   outcomeContract.outcomeGoal.toLowerCase().includes('continuous') ||
                   outcomeContract.outcomeGoal.toLowerCase().includes('monitor')
  
  if (isOngoing) {
    return {
      schedule: 'daily',
      monitor: {
        type: 'kpi',
        config: {
          kpiKey: 'completion_status',
          targetValue: 'completed',
        },
      },
    }
  }
  
  return undefined
}

/**
 * Get proof requirements based on path and domain
 */
function getProofRequirements(path: CompletionPath, domainConfig: any): string[] {
  const requirements: string[] = []
  
  switch (path) {
    case 'native':
      requirements.push('API response ID')
      requirements.push('Timestamp')
      if (domainConfig?.proofRequirements) {
        requirements.push(...domainConfig.proofRequirements)
      }
      break
      
    case 'browser':
      requirements.push('Screenshot hash')
      requirements.push('DOM snapshot hash')
      requirements.push('URL')
      requirements.push('Timestamp')
      break
      
    case 'assisted':
      requirements.push('User confirmation')
      requirements.push('Completion timestamp')
      break
      
    case 'delegated':
      requirements.push('Implementation confirmation')
      requirements.push('Webhook/API response')
      break
      
    case 'cognitive':
      requirements.push('Content hash')
      requirements.push('Generation timestamp')
      break
  }
  
  return requirements
}

/**
 * Estimate completion time
 */
function estimateCompletionTime(path: CompletionPath, artifactCount: number): string {
  const baseTimes: Record<CompletionPath, number> = {
    native: 30, // seconds
    browser: 60, // seconds
    assisted: 120, // seconds (user-dependent)
    delegated: 300, // seconds (implementation-dependent)
    cognitive: 10, // seconds
  }
  
  const baseTime = baseTimes[path] || 60
  const totalSeconds = baseTime + (artifactCount * 10)
  
  if (totalSeconds < 60) {
    return `${totalSeconds}s`
  } else if (totalSeconds < 3600) {
    return `${Math.ceil(totalSeconds / 60)}m`
  } else {
    return `${Math.ceil(totalSeconds / 3600)}h`
  }
}
