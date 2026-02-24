/**
 * Monitoring Dashboard
 * 
 * Real-time system health and performance monitoring
 */

import { createClient } from '@/lib/supabase/server'

export interface SystemHealth {
  status: 'healthy' | 'degraded' | 'unhealthy'
  timestamp: string
  checks: Array<{
    name: string
    status: 'ok' | 'degraded' | 'failed'
    message?: string
    duration?: number
  }>
}

export interface SystemMetrics {
  timestamp: string
  
  // Request metrics
  totalRequests: number
  successfulRequests: number
  failedRequests: number
  averageResponseTime: number
  p95ResponseTime: number
  p99ResponseTime: number
  
  // Execution metrics
  activeExecutions: number
  queuedExecutions: number
  completedExecutions24h: number
  failedExecutions24h: number
  
  // Connector health
  connectorStatus: Array<{
    connectorId: string
    status: 'healthy' | 'degraded' | 'down'
    lastSuccess?: string
    lastFailure?: string
    errorRate: number
  }>
  
  // Resource usage
  databaseLatency: number
  cacheHitRate: number
  
  // Error rates
  errorRate: number
  criticalErrors24h: number
}

/**
 * Get system health
 */
export async function getSystemHealth(): Promise<SystemHealth> {
  const supabase = await createClient()
  const checks: SystemHealth['checks'] = []
  
  // Database check
  const dbStart = Date.now()
  try {
    const { error } = await supabase.from('users').select('id').limit(1)
    checks.push({
      name: 'database',
      status: error ? 'failed' : 'ok',
      message: error ? error.message : undefined,
      duration: Date.now() - dbStart,
    })
  } catch (error: any) {
    checks.push({
      name: 'database',
      status: 'failed',
      message: error.message,
      duration: Date.now() - dbStart,
    })
  }
  
  // Storage check
  const storageStart = Date.now()
  try {
    const { error } = await supabase.storage.from('user-files').list('', { limit: 1 })
    checks.push({
      name: 'storage',
      status: error ? 'degraded' : 'ok',
      message: error ? error.message : undefined,
      duration: Date.now() - storageStart,
    })
  } catch (error: any) {
    checks.push({
      name: 'storage',
      status: 'degraded',
      message: error.message,
      duration: Date.now() - storageStart,
    })
  }
  
  // Circuit breakers check
  const circuitStart = Date.now()
  try {
    const { data: tripped, error } = await supabase
      .from('circuit_breakers')
      .select('connector_id')
      .eq('tripped', true)
      .limit(10)
    
    checks.push({
      name: 'circuit_breakers',
      status: tripped && tripped.length > 0 ? 'degraded' : 'ok',
      message: tripped && tripped.length > 0 ? `${tripped.length} circuit breakers tripped` : undefined,
      duration: Date.now() - circuitStart,
    })
  } catch (error: any) {
    checks.push({
      name: 'circuit_breakers',
      status: 'degraded',
      message: error.message,
      duration: Date.now() - circuitStart,
    })
  }
  
  const failedChecks = checks.filter(c => c.status === 'failed').length
  const degradedChecks = checks.filter(c => c.status === 'degraded').length
  
  let overallStatus: 'healthy' | 'degraded' | 'unhealthy'
  if (failedChecks > 0) {
    overallStatus = 'unhealthy'
  } else if (degradedChecks > 0) {
    overallStatus = 'degraded'
  } else {
    overallStatus = 'healthy'
  }
  
  return {
    status: overallStatus,
    timestamp: new Date().toISOString(),
    checks,
  }
}

/**
 * Get system metrics
 */
export async function getSystemMetrics(): Promise<SystemMetrics> {
  const supabase = await createClient()
  const now = new Date()
  const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  
  // Get execution metrics
  const { data: executions, error: execError } = await supabase
    .from('execution_jobs')
    .select('status, created_at, started_at, completed_at')
    .gte('created_at', last24h.toISOString())
  
  if (execError) {
    console.error('Failed to fetch executions:', execError)
  }
  
  const execs = executions || []
  const activeExecutions = execs.filter(e => e.status === 'running').length
  const queuedExecutions = execs.filter(e => e.status === 'queued').length
  const completedExecutions24h = execs.filter(e => e.status === 'completed').length
  const failedExecutions24h = execs.filter(e => e.status === 'failed').length
  
  // Calculate response times
  const completedExecs = execs.filter(e => 
    e.status === 'completed' && e.completed_at && e.started_at
  )
  
  const responseTimes = completedExecs
    .map(e => {
      if (e.completed_at && e.started_at) {
        return new Date(e.completed_at).getTime() - new Date(e.started_at).getTime()
      }
      return null
    })
    .filter((t): t is number => t !== null)
    .sort((a, b) => a - b)
  
  const totalRequests = execs.length
  const successfulRequests = completedExecutions24h
  const failedRequests = failedExecutions24h
  const averageResponseTime = responseTimes.length > 0
    ? responseTimes.reduce((sum, t) => sum + t, 0) / responseTimes.length
    : 0
  
  const p95Index = Math.floor(responseTimes.length * 0.95)
  const p99Index = Math.floor(responseTimes.length * 0.99)
  const p95ResponseTime = responseTimes[p95Index] || 0
  const p99ResponseTime = responseTimes[p99Index] || 0
  
  // Get connector status
  const { data: connectors, error: connectorError } = await supabase
    .from('connector_incidents')
    .select('connector_id, created_at')
    .gte('created_at', last24h.toISOString())
  
  if (connectorError) {
    console.error('Failed to fetch connector incidents:', connectorError)
  }
  
  const incidents = connectors || []
  const connectorMap = new Map<string, { total: number; failures: number; lastFailure?: Date }>()
  
  incidents.forEach(incident => {
    const connectorId = incident.connector_id || 'unknown'
    const current = connectorMap.get(connectorId) || { total: 0, failures: 0 }
    current.total++
    current.failures++
    current.lastFailure = new Date(incident.created_at)
    connectorMap.set(connectorId, current)
  })
  
  const connectorStatus = Array.from(connectorMap.entries()).map(([connectorId, stats]) => {
    const errorRate = stats.total > 0 ? stats.failures / stats.total : 0
    let status: 'healthy' | 'degraded' | 'down'
    if (errorRate > 0.5) {
      status = 'down'
    } else if (errorRate > 0.1) {
      status = 'degraded'
    } else {
      status = 'healthy'
    }
    
    return {
      connectorId,
      status,
      lastFailure: stats.lastFailure?.toISOString(),
      errorRate,
    }
  })
  
  // Get error rate
  const errorRate = totalRequests > 0 ? failedRequests / totalRequests : 0
  
  // Get critical errors (from audit logs)
  const { data: criticalErrors, error: errorError } = await supabase
    .from('audit_logs')
    .select('id')
    .eq('action_type', 'capability_failed')
    .gte('created_at', last24h.toISOString())
  
  if (errorError) {
    console.error('Failed to fetch critical errors:', errorError)
  }
  
  const criticalErrors24h = criticalErrors?.length || 0
  
  return {
    timestamp: now.toISOString(),
    totalRequests,
    successfulRequests,
    failedRequests,
    averageResponseTime,
    p95ResponseTime,
    p99ResponseTime,
    activeExecutions,
    queuedExecutions,
    completedExecutions24h,
    failedExecutions24h,
    connectorStatus,
    databaseLatency: 0, // Would need actual DB latency tracking
    cacheHitRate: 0, // Would need cache metrics
    errorRate,
    criticalErrors24h,
  }
}
