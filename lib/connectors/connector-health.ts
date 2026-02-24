/**
 * PHASE 6: Connector Framework & Reliability
 * 
 * Connector Health Monitoring & Auto-Repair
 * 
 * Monitors connector health, detects issues, and automatically repairs common problems.
 */

import { createClient } from '@/lib/supabase/server'
import { Connector, ConnectorStatus } from './types'
import { refreshOAuthToken, connectorIdToProvider } from './token-management'

export interface ConnectorHealthCheck {
  connectorId: string
  userId: string
  healthy: boolean
  status: ConnectorStatus
  lastCheck: string
  error?: string
  errorCode?: string
  autoRepaired?: boolean
  repairAction?: string
}

export interface ConnectorHealthMetrics {
  connectorId: string
  userId: string
  totalChecks: number
  healthyChecks: number
  unhealthyChecks: number
  autoRepairs: number
  lastHealthyCheck?: string
  lastUnhealthyCheck?: string
  averageResponseTime?: number
}

/**
 * Common connector error codes
 */
export enum ConnectorErrorCode {
  TOKEN_EXPIRED = 'TOKEN_EXPIRED',
  TOKEN_REVOKED = 'TOKEN_REVOKED',
  RATE_LIMIT = 'RATE_LIMIT',
  INVALID_CREDENTIALS = 'INVALID_CREDENTIALS',
  NETWORK_ERROR = 'NETWORK_ERROR',
  API_ERROR = 'API_ERROR',
  PERMISSION_DENIED = 'PERMISSION_DENIED',
  SCOPE_MISSING = 'SCOPE_MISSING',
  CONNECTION_TIMEOUT = 'CONNECTION_TIMEOUT',
  UNKNOWN = 'UNKNOWN',
}

/**
 * Perform health check on a connector
 */
export async function performConnectorHealthCheck(
  connector: Connector,
  userId: string
): Promise<ConnectorHealthCheck> {
  const startTime = Date.now()
  
  try {
    const healthResult = await connector.healthCheck(userId)
    const responseTime = Date.now() - startTime

    const healthCheck: ConnectorHealthCheck = {
      connectorId: connector.id,
      userId,
      healthy: healthResult.healthy,
      status: healthResult.healthy ? 'connected' : 'error',
      lastCheck: new Date().toISOString(),
      error: healthResult.error,
    }

    // If unhealthy, try to diagnose and auto-repair
    if (!healthResult.healthy && healthResult.error) {
      const diagnosis = diagnoseConnectorError(healthResult.error)
      healthCheck.errorCode = diagnosis.errorCode

      // Attempt auto-repair
      const repairResult = await attemptAutoRepair(connector, userId, diagnosis)
      if (repairResult.success) {
        healthCheck.autoRepaired = true
        healthCheck.repairAction = repairResult.action
        healthCheck.healthy = true
        healthCheck.status = 'connected'
      }
    }

    // Log health check
    await logHealthCheck(healthCheck, responseTime)

    return healthCheck
  } catch (error: any) {
    const healthCheck: ConnectorHealthCheck = {
      connectorId: connector.id,
      userId,
      healthy: false,
      status: 'error',
      lastCheck: new Date().toISOString(),
      error: error.message || 'Health check failed',
      errorCode: ConnectorErrorCode.UNKNOWN,
    }

    await logHealthCheck(healthCheck, Date.now() - startTime)

    return healthCheck
  }
}

/**
 * Diagnose connector error from error message
 */
function diagnoseConnectorError(error: string): {
  errorCode: ConnectorErrorCode
  canAutoRepair: boolean
} {
  const lowerError = error.toLowerCase()

  // Token expired
  if (lowerError.includes('expired') || lowerError.includes('token expired')) {
    return { errorCode: ConnectorErrorCode.TOKEN_EXPIRED, canAutoRepair: true }
  }

  // Token revoked
  if (lowerError.includes('revoked') || lowerError.includes('invalid token')) {
    return { errorCode: ConnectorErrorCode.TOKEN_REVOKED, canAutoRepair: false }
  }

  // Rate limit
  if (lowerError.includes('rate limit') || lowerError.includes('too many requests')) {
    return { errorCode: ConnectorErrorCode.RATE_LIMIT, canAutoRepair: true }
  }

  // Invalid credentials
  if (lowerError.includes('invalid credentials') || lowerError.includes('unauthorized')) {
    return { errorCode: ConnectorErrorCode.INVALID_CREDENTIALS, canAutoRepair: false }
  }

  // Permission denied
  if (lowerError.includes('permission') || lowerError.includes('forbidden')) {
    return { errorCode: ConnectorErrorCode.PERMISSION_DENIED, canAutoRepair: false }
  }

  // Missing scope
  if (lowerError.includes('scope') || lowerError.includes('permission')) {
    return { errorCode: ConnectorErrorCode.SCOPE_MISSING, canAutoRepair: false }
  }

  // Network error
  if (lowerError.includes('network') || lowerError.includes('timeout') || lowerError.includes('connection')) {
    return { errorCode: ConnectorErrorCode.NETWORK_ERROR, canAutoRepair: true }
  }

  return { errorCode: ConnectorErrorCode.UNKNOWN, canAutoRepair: false }
}

/**
 * Attempt to auto-repair connector issue
 */
async function attemptAutoRepair(
  connector: Connector,
  userId: string,
  diagnosis: { errorCode: ConnectorErrorCode; canAutoRepair: boolean }
): Promise<{ success: boolean; action?: string }> {
  if (!diagnosis.canAutoRepair) {
    return { success: false }
  }

  try {
    switch (diagnosis.errorCode) {
      case ConnectorErrorCode.TOKEN_EXPIRED:
        // Try to refresh token
        return await refreshConnectorToken(connector, userId)

      case ConnectorErrorCode.RATE_LIMIT:
        // Wait and retry (would be handled by retry logic)
        return { success: true, action: 'Rate limit detected, will retry with backoff' }

      case ConnectorErrorCode.NETWORK_ERROR:
        // Retry connection
        const reconnectResult = await connector.connect(userId)
        if (reconnectResult.success) {
          return { success: true, action: 'Reconnected after network error' }
        }
        return { success: false }

      default:
        return { success: false }
    }
  } catch (error) {
    console.warn(`Auto-repair failed for connector ${connector.id}:`, error)
    return { success: false }
  }
}

/**
 * Refresh connector token (for OAuth connectors). Uses token-management; no retry on auth failure.
 */
async function refreshConnectorToken(
  connector: Connector,
  userId: string
): Promise<{ success: boolean; action?: string }> {
  try {
    const provider = connectorIdToProvider(connector.id)
    const result = await refreshOAuthToken(userId, connector.id, provider)
    if (result.success) {
      return { success: true, action: 'Token refreshed' }
    }
    // Do NOT retry auth failures (TOKEN_REVOKED, INVALID_CREDENTIALS) - require reconnect
    if (result.requiresReauth) {
      return { success: false }
    }
    return { success: false }
  } catch (error) {
    console.warn(`Token refresh failed for connector ${connector.id}:`, error)
    return { success: false }
  }
}

/**
 * Log health check result
 */
async function logHealthCheck(
  healthCheck: ConnectorHealthCheck,
  responseTime: number
): Promise<void> {
  try {
    const supabase = await createClient()
    await supabase.from('connector_health_checks').insert({
      connector_id: healthCheck.connectorId,
      user_id: healthCheck.userId,
      healthy: healthCheck.healthy,
      status: healthCheck.status,
      error: healthCheck.error,
      error_code: healthCheck.errorCode,
      auto_repaired: healthCheck.autoRepaired || false,
      repair_action: healthCheck.repairAction,
      response_time_ms: responseTime,
      created_at: healthCheck.lastCheck,
    })
  } catch (error) {
    console.warn('Failed to log health check:', error)
  }
}

/**
 * Get connector health metrics
 */
export async function getConnectorHealthMetrics(
  connectorId: string,
  userId: string
): Promise<ConnectorHealthMetrics> {
  try {
    const supabase = await createClient()
    const { data } = await supabase
      .from('connector_health_checks')
      .select('*')
      .eq('connector_id', connectorId)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(100)

    if (!data || data.length === 0) {
      return {
        connectorId,
        userId,
        totalChecks: 0,
        healthyChecks: 0,
        unhealthyChecks: 0,
        autoRepairs: 0,
      }
    }

    const healthyChecks = data.filter(c => c.healthy).length
    const unhealthyChecks = data.filter(c => !c.healthy).length
    const autoRepairs = data.filter(c => c.auto_repaired).length
    const lastHealthy = data.find(c => c.healthy)?.created_at
    const lastUnhealthy = data.find(c => !c.healthy)?.created_at
    const avgResponseTime =
      data.reduce((sum, c) => sum + (c.response_time_ms || 0), 0) / data.length

    return {
      connectorId,
      userId,
      totalChecks: data.length,
      healthyChecks,
      unhealthyChecks,
      autoRepairs,
      lastHealthyCheck: lastHealthy,
      lastUnhealthyCheck: lastUnhealthy,
      averageResponseTime: avgResponseTime,
    }
  } catch (error) {
    console.warn('Failed to get connector health metrics:', error)
    return {
      connectorId,
      userId,
      totalChecks: 0,
      healthyChecks: 0,
      unhealthyChecks: 0,
      autoRepairs: 0,
    }
  }
}

/**
 * Schedule periodic health checks for all connectors
 */
export async function scheduleConnectorHealthChecks(userId: string): Promise<void> {
  // This would be called by a cron job or background worker
  // For now, it's a placeholder for the scheduling logic
  console.log(`Scheduling health checks for user ${userId}`)
}
