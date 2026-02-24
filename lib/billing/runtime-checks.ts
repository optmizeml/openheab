/**
 * Runtime Permission Checks Using Entitlements
 * 
 * All runtime checks must use entitlements, NOT plan names
 */

import { checkEntitlementWithGrace } from './grace-period'
import { EntitlementFeature } from './entitlements'

/**
 * Check if user can start a new execution
 */
export async function canStartExecution(userId: string): Promise<{
  allowed: boolean
  reason?: string
}> {
  return await checkEntitlementWithGrace(userId, 'execution')
}

/**
 * Check if user can create a new monitor
 */
export async function canCreateMonitor(userId: string): Promise<{
  allowed: boolean
  reason?: string
}> {
  return await checkEntitlementWithGrace(userId, 'monitors')
}

/**
 * Check if user can create a new responsibility
 */
export async function canCreateResponsibility(userId: string): Promise<{
  allowed: boolean
  reason?: string
}> {
  return await checkEntitlementWithGrace(userId, 'responsibilities')
}

/**
 * Check if user has priority execution
 */
export async function hasPriorityExecution(userId: string): Promise<boolean> {
  const result = await checkEntitlementWithGrace(userId, 'priority_execution')
  return result.allowed
}

/**
 * Check if user can access history
 */
export async function canAccessHistory(userId: string): Promise<boolean> {
  const result = await checkEntitlementWithGrace(userId, 'history_access')
  return result.allowed
}
