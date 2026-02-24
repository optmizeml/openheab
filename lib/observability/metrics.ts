// Metrics tracking for system health
import { createServiceClient } from '@/lib/supabase/service'

export type MetricType = 
  | 'sync_run'
  | 'action_created'
  | 'action_executed'
  | 'action_overridden'
  | 'action_approved'
  | 'command_executed'
  | 'orchestrator_run'
  | 'token_refresh'
  | 'token_refresh_failed'

export type MetricStatus = 'success' | 'failure' | 'error'

export interface MetricMetadata {
  [key: string]: any
}

export async function trackMetric(
  metricType: MetricType,
  status: MetricStatus,
  options: {
    integration?: 'gmail' | 'slack' | 'calendar'
    userId?: string
    errorMessage?: string
    metadata?: MetricMetadata
  } = {}
): Promise<void> {
  try {
    const supabase = createServiceClient()
    await supabase.from('metrics').insert({
      metric_type: metricType,
      integration: options.integration || null,
      status,
      error_message: options.errorMessage || null,
      metadata: options.metadata || {},
      user_id: options.userId || null,
    })
  } catch (error) {
    // Don't fail if metrics tracking fails
    console.error('Failed to track metric:', error)
  }
}

export async function getMetrics(
  metricType?: MetricType,
  integration?: string,
  hours: number = 24
): Promise<Array<{
  metric_type: string
  status: string
  count: number
}>> {
  const supabase = createServiceClient()
  const since = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString()

  let query = supabase
    .from('metrics')
    .select('metric_type, status')
    .gte('created_at', since)

  if (metricType) {
    query = query.eq('metric_type', metricType)
  }

  if (integration) {
    query = query.eq('integration', integration)
  }

  const { data } = await query

  if (!data) return []

  // Aggregate counts
  const counts: Record<string, Record<string, number>> = {}
  for (const row of data) {
    if (!counts[row.metric_type]) {
      counts[row.metric_type] = {}
    }
    counts[row.metric_type][row.status] = (counts[row.metric_type][row.status] || 0) + 1
  }

  const result: Array<{ metric_type: string; status: string; count: number }> = []
  for (const [type, statusCounts] of Object.entries(counts)) {
    for (const [status, count] of Object.entries(statusCounts)) {
      result.push({ metric_type: type, status, count })
    }
  }

  return result
}
