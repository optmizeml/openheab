export const dynamic = 'force-dynamic'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { FirstWinScreen } from '@/components/onboarding/first-win-screen'

export default async function FirstWinPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/auth/login')
  }

  const { data: profile } = await supabase
    .from('identity_profiles')
    .select('first_win_completed, first_win_feedback')
    .eq('user_id', user.id)
    .single()

  // If already completed first win, redirect to home
  if (profile?.first_win_completed) {
    redirect('/home')
  }

  // Get first orchestrator run results
  const { data: lastRun } = await supabase
    .from('orchestrator_runs')
    .select('*')
    .eq('user_id', user.id)
    .order('started_at', { ascending: false })
    .limit(1)
    .single()

  // Get actions from the run
  const runId = lastRun?.run_id
  const { data: actions } = runId
    ? await supabase
        .from('agent_actions')
        .select('*')
        .eq('user_id', user.id)
        .gte('created_at', lastRun?.started_at || new Date().toISOString())
        .limit(20)
    : { data: [] }

  // Calculate stats
  const executed = lastRun?.actions_executed || 0
  const timeSavedMinutes = (actions || []).reduce((acc, action) => {
    if (action.status === 'completed') {
      if (action.action_type === 'email_reply' || action.action_type === 'email_sent') return acc + 3
      if (action.action_type?.includes('calendar')) return acc + 2
      return acc + 5
    }
    return acc
  }, 0)

  // Get top 3 actions
  const topActions = (actions || [])
    .filter(a => a.status === 'completed')
    .slice(0, 3)
    .map(a => ({
      summary: a.user_visible_summary || a.explanation || 'Action completed',
      agent_name: a.agent_name,
    }))

  return (
    <FirstWinScreen
      user={user}
      actionsHandled={executed}
      timeSavedMinutes={timeSavedMinutes}
      topActions={topActions}
      runId={runId || undefined}
    />
  )
}
