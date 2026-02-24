/**
 * PHASE 9: Performance Monitoring
 * 
 * Real-time performance monitoring and alerting
 */

import { createClient } from '@/lib/supabase/server'
import { recordMetric, getMetrics, calculatePercentile, calculateAverage } from './production-observability'

export interface PerformanceAlert {
  id: string
  metric: string
  threshold: number
  currentValue: number
  severity: 'critical' | 'warning' | 'info'
  message: string
  timestamp: string
  acknowledged: boolean
}

export interface PerformanceThreshold {
  metric: string
  warning: number
  critical: number
  window: string // e.g., '5m', '1h', '24h'
  aggregation: 'avg' | 'p95' | 'p99' | 'max'
}

const DEFAULT_THRESHOLDS: PerformanceThreshold[] = [
  {
    metric: 'operation.router.duration',
    warning: 500,
    critical: 1000,
    window: '5m',
    aggregation: 'p95',
  },
  {
    metric: 'operation.planner.duration',
    warning: 2000,
    critical: 5000,
    window: '5m',
    aggregation: 'p95',
  },
  {
    metric: 'operation.executor.duration',
    warning: 3000,
    critical: 10000,
    window: '5m',
    aggregation: 'p95',
  },
  {
    metric: 'errors.total',
    warning: 10,
    critical: 50,
    window: '5m',
    aggregation: 'avg',
  },
  {
    metric: 'operation.*.failure',
    warning: 5,
    critical: 20,
    window: '5m',
    aggregation: 'avg',
  },
]

/**
 * Check performance thresholds and generate alerts
 */
export async function checkPerformanceThresholds(): Promise<PerformanceAlert[]> {
  const alerts: PerformanceAlert[] = []
  const now = new Date()
  const thresholds = await getPerformanceThresholds()

  for (const threshold of thresholds) {
    const windowMs = parseWindow(threshold.window)
    const startTime = new Date(now.getTime() - windowMs).toISOString()
    const endTime = now.toISOString()

    // Get metrics for this threshold
    const metrics = await getMetrics(threshold.metric, startTime, endTime)

    if (metrics.length === 0) continue

    // Calculate aggregated value
    let value: number
    switch (threshold.aggregation) {
      case 'avg':
        value = calculateAverage(metrics)
        break
      case 'p95':
        value = calculatePercentile(metrics, 95)
        break
      case 'p99':
        value = calculatePercentile(metrics, 99)
        break
      case 'max':
        value = Math.max(...metrics.map(m => m.value))
        break
      default:
        value = calculateAverage(metrics)
    }

    // Check thresholds
    if (value >= threshold.critical) {
      alerts.push({
        id: `alert_${Date.now()}_${Math.random().toString(36).substring(7)}`,
        metric: threshold.metric,
        threshold: threshold.critical,
        currentValue: value,
        severity: 'critical',
        message: `${threshold.metric} exceeded critical threshold: ${value} >= ${threshold.critical}`,
        timestamp: now.toISOString(),
        acknowledged: false,
      })
    } else if (value >= threshold.warning) {
      alerts.push({
        id: `alert_${Date.now()}_${Math.random().toString(36).substring(7)}`,
        metric: threshold.metric,
        threshold: threshold.warning,
        currentValue: value,
        severity: 'warning',
        message: `${threshold.metric} exceeded warning threshold: ${value} >= ${threshold.warning}`,
        timestamp: now.toISOString(),
        acknowledged: false,
      })
    }
  }

  // Store alerts
  if (alerts.length > 0) {
    await storeAlerts(alerts)
  }

  return alerts
}

/**
 * Get performance thresholds
 */
async function getPerformanceThresholds(): Promise<PerformanceThreshold[]> {
  try {
    const supabase = await createClient()
    const { data } = await supabase.from('performance_thresholds').select('*')

    if (data && data.length > 0) {
      return data.map((row: any) => ({
        metric: row.metric,
        warning: row.warning,
        critical: row.critical,
        window: row.window,
        aggregation: row.aggregation,
      }))
    }

    return DEFAULT_THRESHOLDS
  } catch (error) {
    console.error('Failed to get performance thresholds:', error)
    return DEFAULT_THRESHOLDS
  }
}

/**
 * Parse time window string to milliseconds
 */
function parseWindow(window: string): number {
  const match = window.match(/^(\d+)([mhd])$/)
  if (!match) return 5 * 60 * 1000 // Default 5 minutes

  const value = parseInt(match[1], 10)
  const unit = match[2]

  switch (unit) {
    case 'm':
      return value * 60 * 1000
    case 'h':
      return value * 60 * 60 * 1000
    case 'd':
      return value * 24 * 60 * 60 * 1000
    default:
      return 5 * 60 * 1000
  }
}

/**
 * Store alerts
 */
async function storeAlerts(alerts: PerformanceAlert[]): Promise<void> {
  try {
    const supabase = await createClient()
    await supabase.from('performance_alerts').insert(
      alerts.map(alert => ({
        id: alert.id,
        metric: alert.metric,
        threshold: alert.threshold,
        current_value: alert.currentValue,
        severity: alert.severity,
        message: alert.message,
        timestamp: alert.timestamp,
        acknowledged: alert.acknowledged,
      }))
    )
  } catch (error) {
    console.error('Failed to store alerts:', error)
  }
}

/**
 * Get active alerts
 */
export async function getActiveAlerts(
  severity?: PerformanceAlert['severity'],
  limit: number = 100
): Promise<PerformanceAlert[]> {
  try {
    const supabase = await createClient()
    let query = supabase
      .from('performance_alerts')
      .select('*')
      .eq('acknowledged', false)
      .order('timestamp', { ascending: false })
      .limit(limit)

    if (severity) {
      query = query.eq('severity', severity)
    }

    const { data } = await query
    return (data || []).map((row: any) => ({
      id: row.id,
      metric: row.metric,
      threshold: row.threshold,
      currentValue: row.current_value,
      severity: row.severity,
      message: row.message,
      timestamp: row.timestamp,
      acknowledged: row.acknowledged,
    }))
  } catch (error) {
    console.error('Failed to get active alerts:', error)
    return []
  }
}

/**
 * Acknowledge alert
 */
export async function acknowledgeAlert(alertId: string): Promise<void> {
  try {
    const supabase = await createClient()
    await supabase
      .from('performance_alerts')
      .update({ acknowledged: true })
      .eq('id', alertId)
  } catch (error) {
    console.error('Failed to acknowledge alert:', error)
  }
}

/**
 * Get performance dashboard data
 */
export async function getPerformanceDashboard(
  startTime: string,
  endTime: string
): Promise<{
  operations: Array<{
    name: string
    avgDuration: number
    p95Duration: number
    p99Duration: number
    successRate: number
    errorRate: number
    totalCalls: number
  }>
  errors: Array<{
    type: string
    count: number
    lastOccurred: string
  }>
  alerts: PerformanceAlert[]
}> {
  const operations = ['router', 'planner', 'executor', 'researcher', 'swarm']
  const operationStats = []

  for (const op of operations) {
    const durationMetrics = await getMetrics(`operation.${op}.duration`, startTime, endTime)
    const successMetrics = await getMetrics(`operation.${op}.success`, startTime, endTime)
    const failureMetrics = await getMetrics(`operation.${op}.failure`, startTime, endTime)

    const totalCalls = successMetrics.length + failureMetrics.length
    const successCount = successMetrics.length
    const errorCount = failureMetrics.length

    operationStats.push({
      name: op,
      avgDuration: calculateAverage(durationMetrics),
      p95Duration: calculatePercentile(durationMetrics, 95),
      p99Duration: calculatePercentile(durationMetrics, 99),
      successRate: totalCalls > 0 ? successCount / totalCalls : 0,
      errorRate: totalCalls > 0 ? errorCount / totalCalls : 0,
      totalCalls,
    })
  }

  // Get error breakdown
  const errorMetrics = await getMetrics('errors.total', startTime, endTime)
  const errorBreakdown: Record<string, { count: number; lastOccurred: string }> = {}

  errorMetrics.forEach(metric => {
    const errorType = metric.tags.error_type || 'unknown'
    if (!errorBreakdown[errorType]) {
      errorBreakdown[errorType] = { count: 0, lastOccurred: metric.timestamp }
    }
    errorBreakdown[errorType].count++
    if (metric.timestamp > errorBreakdown[errorType].lastOccurred) {
      errorBreakdown[errorType].lastOccurred = metric.timestamp
    }
  })

  const errors = Object.entries(errorBreakdown).map(([type, data]) => ({
    type,
    ...data,
  }))

  // Get active alerts
  const alerts = await getActiveAlerts(undefined, 50)

  return {
    operations: operationStats,
    errors,
    alerts,
  }
}
