export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET() {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Get last orchestrator run
    const { data: lastOrchestratorRun } = await supabase
      .from('orchestrator_runs')
      .select('*')
      .eq('user_id', user.id)
      .order('started_at', { ascending: false })
      .limit(1)
      .single()

    // Get last error from orchestrator runs (sanitized)
    const { data: lastError } = await supabase
      .from('orchestrator_runs')
      .select('provider_errors, status, finished_at')
      .eq('user_id', user.id)
      .not('provider_errors', 'is', null)
      .order('finished_at', { ascending: false })
      .limit(1)
      .single()

    // Get OAuth connection status and last sync times (if tracked)
    const { data: connections } = await supabase
      .from('oauth_connections')
      .select('provider, updated_at, token_expires_at')
      .eq('user_id', user.id)

    // Get recent actions to determine sync activity (heuristic)
    const { data: recentActions } = await supabase
      .from('agent_actions')
      .select('agent_name, created_at, status')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(20)

    // Extract last sync times from actions (heuristic approach)
    const lastGmailActivity = recentActions?.find(a => a.agent_name === 'InboxAgent' && a.status === 'completed')?.created_at || null
    const lastCalendarActivity = recentActions?.find(a => a.agent_name === 'SchedulerAgent' && a.status === 'completed')?.created_at || null
    const lastSlackActivity = recentActions?.find(a => a.agent_name === 'InboxAgent' && a.status === 'completed')?.created_at || null // Slack uses InboxAgent

    // Sanitize error message (remove PII)
    const sanitizedError = lastError?.provider_errors && Array.isArray(lastError.provider_errors) && lastError.provider_errors.length > 0
      ? (lastError.provider_errors[0] as any).error?.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[email]') // Remove emails
           .replace(/\b\d{4}-\d{2}-\d{2}\b/g, '[date]') // Remove dates
           .substring(0, 200) // Limit length
      : null

    const status = {
      orchestrator: {
        lastRun: lastOrchestratorRun?.started_at || null,
        lastStatus: lastOrchestratorRun?.status || 'never_run',
        actionsCreated: lastOrchestratorRun?.actions_created || 0,
        actionsExecuted: lastOrchestratorRun?.actions_executed || 0,
        actionsNeedsUser: lastOrchestratorRun?.actions_needs_user || 0,
      },
      gmail: {
        connected: !!connections?.find(c => c.provider === 'google'),
        lastSync: lastGmailActivity,
        tokenExpiresAt: connections?.find(c => c.provider === 'google')?.token_expires_at || null,
      },
      calendar: {
        connected: !!connections?.find(c => c.provider === 'google'), // Same as Gmail
        lastSync: lastCalendarActivity,
        tokenExpiresAt: connections?.find(c => c.provider === 'google')?.token_expires_at || null,
      },
      slack: {
        connected: !!connections?.find(c => c.provider === 'slack'),
        lastSync: lastSlackActivity,
        tokenExpiresAt: connections?.find(c => c.provider === 'slack')?.token_expires_at || null,
      },
      lastError: sanitizedError && lastError ? {
        message: sanitizedError,
        timestamp: lastError.finished_at,
        source: 'orchestrator',
      } : null,
    }

    return NextResponse.json(status)
  } catch (error: any) {
    console.error('System status error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
