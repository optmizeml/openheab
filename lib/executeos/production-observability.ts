/**
 * PHASE 9: Production Observability
 * 
 * Enhanced observability with metrics, tracing, and structured logging
 */

import { createClient } from '@/lib/supabase/server'

export interface Metric {
  name: string
  value: number
  unit: string
  tags: Record<string, string>
  timestamp: string
}

export interface Trace {
  traceId: string
  spanId: string
  parentSpanId?: string
  operation: string
  service: string
  startTime: string
  endTime?: string
  duration?: number
  tags: Record<string, string>
  logs: Array<{ timestamp: string; level: string; message: string; fields?: Record<string, any> }>
}

export interface LogEntry {
  level: 'debug' | 'info' | 'warn' | 'error' | 'fatal'
  message: string
  service: string
  traceId?: string
  spanId?: string
  userId?: string
  fields?: Record<string, any>
  timestamp: string
}

/**
 * Record a metric
 */
export async function recordMetric(
  metric: Omit<Metric, 'timestamp'>
): Promise<void> {
  try {
    const supabase = await createClient()
    await supabase.from('production_metrics').insert({
      name: metric.name,
      value: metric.value,
      unit: metric.unit,
      tags: metric.tags,
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    console.error('Failed to record metric:', error)
  }
}

/**
 * Record a trace span
 */
export async function recordTrace(trace: Trace): Promise<void> {
  try {
    const supabase = await createClient()
    await supabase.from('production_traces').insert({
      trace_id: trace.traceId,
      span_id: trace.spanId,
      parent_span_id: trace.parentSpanId,
      operation: trace.operation,
      service: trace.service,
      start_time: trace.startTime,
      end_time: trace.endTime,
      duration: trace.duration,
      tags: trace.tags,
      logs: trace.logs,
    })
  } catch (error) {
    console.error('Failed to record trace:', error)
  }
}

/**
 * Record a structured log entry
 */
export async function recordLog(entry: Omit<LogEntry, 'timestamp'>): Promise<void> {
  try {
    const supabase = await createClient()
    await supabase.from('production_logs').insert({
      level: entry.level,
      message: entry.message,
      service: entry.service,
      trace_id: entry.traceId,
      span_id: entry.spanId,
      user_id: entry.userId,
      fields: entry.fields,
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    console.error('Failed to record log:', error)
  }
}

/**
 * Create a trace context for distributed tracing
 */
export function createTraceContext(operation: string, service: string = 'executeos'): {
  traceId: string
  spanId: string
  startSpan: (operation: string, tags?: Record<string, string>) => TraceSpan
} {
  const traceId = `trace_${Date.now()}_${Math.random().toString(36).substring(7)}`
  const spanId = `span_${Date.now()}_${Math.random().toString(36).substring(7)}`

  return {
    traceId,
    spanId,
    startSpan: (op: string, tags?: Record<string, string>) => {
      return new TraceSpan(traceId, spanId, op, service, tags)
    },
  }
}

/**
 * Trace span for tracking operation duration
 */
export class TraceSpan {
  private startTime: number
  private logs: Array<{ timestamp: string; level: string; message: string; fields?: Record<string, any> }> = []

  constructor(
    private traceId: string,
    private spanId: string,
    private operation: string,
    private service: string,
    private tags: Record<string, string> = {}
  ) {
    this.startTime = Date.now()
  }

  log(level: 'debug' | 'info' | 'warn' | 'error', message: string, fields?: Record<string, any>): void {
    this.logs.push({
      timestamp: new Date().toISOString(),
      level,
      message,
      fields,
    })
  }

  async finish(): Promise<void> {
    const endTime = Date.now()
    const duration = endTime - this.startTime

    await recordTrace({
      traceId: this.traceId,
      spanId: this.spanId,
      operation: this.operation,
      service: this.service,
      startTime: new Date(this.startTime).toISOString(),
      endTime: new Date(endTime).toISOString(),
      duration,
      tags: this.tags,
      logs: this.logs,
    })
  }

  async finishWithError(error: Error): Promise<void> {
    this.log('error', error.message, { error: error.stack })
    await this.finish()
  }
}

/**
 * Record performance metrics
 */
export async function recordPerformanceMetric(
  operation: string,
  duration: number,
  success: boolean,
  tags?: Record<string, string>
): Promise<void> {
  await recordMetric({
    name: `operation.${operation}.duration`,
    value: duration,
    unit: 'ms',
    tags: {
      operation,
      success: success.toString(),
      ...tags,
    },
  })

  await recordMetric({
    name: `operation.${operation}.${success ? 'success' : 'failure'}`,
    value: 1,
    unit: 'count',
    tags: {
      operation,
      ...tags,
    },
  })
}

/**
 * Record error metric
 */
export async function recordErrorMetric(
  error: Error,
  context: {
    service: string
    operation: string
    userId?: string
    traceId?: string
  }
): Promise<void> {
  await recordMetric({
    name: 'errors.total',
    value: 1,
    unit: 'count',
    tags: {
      service: context.service,
      operation: context.operation,
      error_type: error.constructor.name,
      error_message: error.message.substring(0, 100), // Truncate long messages
    },
  })

  await recordLog({
    level: 'error',
    message: error.message,
    service: context.service,
    traceId: context.traceId,
    userId: context.userId,
    fields: {
      operation: context.operation,
      error: error.stack,
    },
  })
}

/**
 * Get metrics for a time range
 */
export async function getMetrics(
  name: string,
  startTime: string,
  endTime: string,
  tags?: Record<string, string>
): Promise<Metric[]> {
  try {
    const supabase = await createClient()
    let query = supabase
      .from('production_metrics')
      .select('*')
      .eq('name', name)
      .gte('timestamp', startTime)
      .lte('timestamp', endTime)
      .order('timestamp', { ascending: true })

    if (tags) {
      Object.entries(tags).forEach(([key, value]) => {
        query = query.eq(`tags->${key}`, value)
      })
    }

    const { data } = await query
    return (data || []).map((row: any) => ({
      name: row.name,
      value: row.value,
      unit: row.unit,
      tags: row.tags,
      timestamp: row.timestamp,
    }))
  } catch (error) {
    console.error('Failed to get metrics:', error)
    return []
  }
}

/**
 * Get traces for a time range
 */
export async function getTraces(
  operation?: string,
  startTime?: string,
  endTime?: string,
  limit: number = 100
): Promise<Trace[]> {
  try {
    const supabase = await createClient()
    let query = supabase
      .from('production_traces')
      .select('*')
      .order('start_time', { ascending: false })
      .limit(limit)

    if (operation) {
      query = query.eq('operation', operation)
    }
    if (startTime) {
      query = query.gte('start_time', startTime)
    }
    if (endTime) {
      query = query.lte('start_time', endTime)
    }

    const { data } = await query
    return (data || []).map((row: any) => ({
      traceId: row.trace_id,
      spanId: row.span_id,
      parentSpanId: row.parent_span_id,
      operation: row.operation,
      service: row.service,
      startTime: row.start_time,
      endTime: row.end_time,
      duration: row.duration,
      tags: row.tags,
      logs: row.logs || [],
    }))
  } catch (error) {
    console.error('Failed to get traces:', error)
    return []
  }
}

/**
 * Get logs for a time range
 */
export async function getLogs(
  level?: LogEntry['level'],
  service?: string,
  startTime?: string,
  endTime?: string,
  limit: number = 100
): Promise<LogEntry[]> {
  try {
    const supabase = await createClient()
    let query = supabase
      .from('production_logs')
      .select('*')
      .order('timestamp', { ascending: false })
      .limit(limit)

    if (level) {
      query = query.eq('level', level)
    }
    if (service) {
      query = query.eq('service', service)
    }
    if (startTime) {
      query = query.gte('timestamp', startTime)
    }
    if (endTime) {
      query = query.lte('timestamp', endTime)
    }

    const { data } = await query
    return (data || []).map((row: any) => ({
      level: row.level,
      message: row.message,
      service: row.service,
      traceId: row.trace_id,
      spanId: row.span_id,
      userId: row.user_id,
      fields: row.fields,
      timestamp: row.timestamp,
    }))
  } catch (error) {
    console.error('Failed to get logs:', error)
    return []
  }
}

/**
 * Calculate percentile from metrics
 */
export function calculatePercentile(metrics: Metric[], percentile: number): number {
  if (metrics.length === 0) return 0
  const sorted = [...metrics].sort((a, b) => a.value - b.value)
  const index = Math.ceil((percentile / 100) * sorted.length) - 1
  return sorted[Math.max(0, index)]?.value || 0
}

/**
 * Calculate average from metrics
 */
export function calculateAverage(metrics: Metric[]): number {
  if (metrics.length === 0) return 0
  const sum = metrics.reduce((acc, m) => acc + m.value, 0)
  return sum / metrics.length
}
