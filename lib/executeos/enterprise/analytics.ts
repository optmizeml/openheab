/**
 * Workspace Analytics
 * 
 * Team-level analytics and insights
 */

import { createClient } from '@/lib/supabase/server'

export interface WorkspaceAnalytics {
  workspaceId: string
  period: 'day' | 'week' | 'month' | 'year'
  startDate: string
  endDate: string
  
  // Execution metrics
  totalExecutions: number
  successfulExecutions: number
  failedExecutions: number
  averageExecutionTime: number
  
  // User activity
  activeUsers: number
  totalUsers: number
  newUsers: number
  
  // Responsibility metrics
  responsibilitiesCreated: number
  responsibilitiesCompleted: number
  responsibilitiesInProgress: number
  
  // Connector usage
  connectorUsage: Array<{
    connectorId: string
    actionCount: number
    successRate: number
  }>
  
  // Cost metrics (if applicable)
  totalCreditsUsed: number
  creditsByCapability: Record<string, number>
  
  // Performance
  averageResponseTime: number
  p95ResponseTime: number
  p99ResponseTime: number
}

/**
 * Get workspace analytics
 */
export async function getWorkspaceAnalytics(
  workspaceId: string,
  period: 'day' | 'week' | 'month' | 'year' = 'month'
): Promise<WorkspaceAnalytics> {
  const supabase = await createClient()
  
  // Calculate date range
  const endDate = new Date()
  const startDate = new Date()
  
  switch (period) {
    case 'day':
      startDate.setDate(startDate.getDate() - 1)
      break
    case 'week':
      startDate.setDate(startDate.getDate() - 7)
      break
    case 'month':
      startDate.setMonth(startDate.getMonth() - 1)
      break
    case 'year':
      startDate.setFullYear(startDate.getFullYear() - 1)
      break
  }
  
  // Get executions
  const { data: executions, error: execError } = await supabase
    .from('execution_jobs')
    .select('*')
    .eq('workspace_id', workspaceId)
    .gte('created_at', startDate.toISOString())
    .lte('created_at', endDate.toISOString())
  
  if (execError) {
    console.error('Failed to fetch executions:', execError)
  }
  
  const execs = executions || []
  const successfulExecutions = execs.filter(e => e.status === 'completed').length
  const failedExecutions = execs.filter(e => e.status === 'failed').length
  
  // Calculate average execution time
  const completedExecs = execs.filter(e => e.status === 'completed' && e.completed_at && e.started_at)
  const avgExecutionTime = completedExecs.length > 0
    ? completedExecs.reduce((sum, e) => {
        const duration = new Date(e.completed_at).getTime() - new Date(e.started_at).getTime()
        return sum + duration
      }, 0) / completedExecs.length
    : 0
  
  // Get workspace members
  const { data: members, error: membersError } = await supabase
    .from('workspace_members')
    .select('user_id, created_at')
    .eq('workspace_id', workspaceId)
  
  if (membersError) {
    console.error('Failed to fetch members:', membersError)
  }
  
  const memberList = members || []
  const newUsers = memberList.filter(m => 
    new Date(m.created_at) >= startDate
  ).length
  
  // Get responsibilities
  const { data: responsibilities, error: respError } = await supabase
    .from('responsibilities')
    .select('status, created_at')
    .eq('workspace_id', workspaceId)
    .gte('created_at', startDate.toISOString())
    .lte('created_at', endDate.toISOString())
  
  if (respError) {
    console.error('Failed to fetch responsibilities:', respError)
  }
  
  const respList = responsibilities || []
  const responsibilitiesCompleted = respList.filter(r => r.status === 'completed').length
  const responsibilitiesInProgress = respList.filter(r => r.status === 'in_progress').length
  
  // Get connector usage (from audit logs)
  const { data: auditLogs, error: auditError } = await supabase
    .from('audit_logs')
    .select('capability_id, action_type, created_at')
    .eq('workspace_id', workspaceId)
    .gte('created_at', startDate.toISOString())
    .lte('created_at', endDate.toISOString())
  
  if (auditError) {
    console.error('Failed to fetch audit logs:', auditError)
  }
  
  const logs = auditLogs || []
  const connectorUsageMap = new Map<string, { total: number; success: number }>()
  
  logs.forEach(log => {
    const connectorId = log.capability_id?.split('.')[0] || 'unknown'
    const current = connectorUsageMap.get(connectorId) || { total: 0, success: 0 }
    current.total++
    if (log.action_type === 'capability_executed') {
      current.success++
    }
    connectorUsageMap.set(connectorId, current)
  })
  
  const connectorUsage = Array.from(connectorUsageMap.entries()).map(([connectorId, stats]) => ({
    connectorId,
    actionCount: stats.total,
    successRate: stats.total > 0 ? stats.success / stats.total : 0,
  }))
  
  // Get credits usage (if applicable)
  const { data: creditsUsage, error: creditsError } = await supabase
    .from('credit_usage')
    .select('capability_id, credits_used')
    .eq('workspace_id', workspaceId)
    .gte('created_at', startDate.toISOString())
    .lte('created_at', endDate.toISOString())
  
  if (creditsError) {
    console.error('Failed to fetch credits usage:', creditsError)
  }
  
  const credits = creditsUsage || []
  const totalCreditsUsed = credits.reduce((sum, c) => sum + (c.credits_used || 0), 0)
  
  const creditsByCapability: Record<string, number> = {}
  credits.forEach(c => {
    const capability = c.capability_id || 'unknown'
    creditsByCapability[capability] = (creditsByCapability[capability] || 0) + (c.credits_used || 0)
  })
  
  // Calculate response times (from execution jobs)
  const responseTimes = completedExecs
    .map(e => {
      if (e.completed_at && e.started_at) {
        return new Date(e.completed_at).getTime() - new Date(e.started_at).getTime()
      }
      return null
    })
    .filter((t): t is number => t !== null)
    .sort((a, b) => a - b)
  
  const avgResponseTime = responseTimes.length > 0
    ? responseTimes.reduce((sum, t) => sum + t, 0) / responseTimes.length
    : 0
  
  const p95Index = Math.floor(responseTimes.length * 0.95)
  const p99Index = Math.floor(responseTimes.length * 0.99)
  const p95ResponseTime = responseTimes[p95Index] || 0
  const p99ResponseTime = responseTimes[p99Index] || 0
  
  return {
    workspaceId,
    period,
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
    totalExecutions: execs.length,
    successfulExecutions,
    failedExecutions,
    averageExecutionTime: avgExecutionTime,
    activeUsers: memberList.length, // Simplified - would need activity tracking
    totalUsers: memberList.length,
    newUsers,
    responsibilitiesCreated: respList.length,
    responsibilitiesCompleted,
    responsibilitiesInProgress,
    connectorUsage,
    totalCreditsUsed,
    creditsByCapability,
    averageResponseTime: avgResponseTime,
    p95ResponseTime,
    p99ResponseTime,
  }
}
