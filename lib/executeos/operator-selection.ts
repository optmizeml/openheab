/**
 * Operator Selection Logic
 * 
 * PHASE 3: Smart operator selection based on task requirements
 */

import { checkLocalOperatorAvailable } from './local-operator'
import { connectorRegistry } from '@/lib/connectors'
import { determineFallback } from './fallback-ladder'

export type OperatorType = 'local_operator' | 'browser_operator' | 'assisted' | 'delegated'

export interface OperatorSelection {
  operator: OperatorType
  available: boolean
  reason?: string
  requiresUserAction?: boolean
  fallbackAvailable?: boolean
  fallbackOperator?: OperatorType
}

/**
 * Select operator based on task requirements
 */
export async function selectOperator(
  capability: string,
  task: string,
  userId: string
): Promise<OperatorSelection> {
  // Check if task requires authenticated web session
  const requiresAuthSession = capability.includes('gmail') ||
                               capability.includes('linkedin') ||
                               capability.includes('authenticated') ||
                               task.toLowerCase().includes('my ') ||
                               task.toLowerCase().includes('your ')
  
  // Check if task is public web
  const isPublicWeb = capability.includes('browser') ||
                      capability.includes('web') ||
                      task.toLowerCase().includes('website') ||
                      task.toLowerCase().includes('public') ||
                      task.toLowerCase().includes('http')
  
  // If requires authenticated session, prefer Local Operator
  if (requiresAuthSession) {
    const localOperator = await checkLocalOperatorAvailable(userId)
    
    if (localOperator.available && localOperator.connected) {
      return {
        operator: 'local_operator',
        available: true,
      }
    }
    
    // Local Operator not available - check fallback
    const fallback = await determineFallback(capability, userId, task)
    
    return {
      operator: 'local_operator',
      available: false,
      reason: 'Local Operator disconnected',
      requiresUserAction: true,
      fallbackAvailable: true,
      fallbackOperator: fallback.method,
    }
  }
  
  // If public web, server-run browser operator is fine
  if (isPublicWeb) {
    const browserConnector = connectorRegistry.getBrowserConnector()
    
    if (browserConnector) {
      return {
        operator: 'browser_operator',
        available: true,
      }
    }
    
    // Browser operator not available - fallback to assisted
    return {
      operator: 'browser_operator',
      available: false,
      reason: 'Browser operator not available',
      fallbackAvailable: true,
      fallbackOperator: 'assisted',
    }
  }
  
  // Default: try Local Operator first, then fallback
  const localOperator = await checkLocalOperatorAvailable(userId)
  
  if (localOperator.available && localOperator.connected) {
    return {
      operator: 'local_operator',
      available: true,
    }
  }
  
  // Fallback to assisted
  return {
    operator: 'local_operator',
    available: false,
    reason: 'Local Operator disconnected',
    requiresUserAction: true,
    fallbackAvailable: true,
    fallbackOperator: 'assisted',
  }
}
