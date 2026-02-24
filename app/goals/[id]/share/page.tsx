import { notFound } from 'next/navigation'
import { createServiceClient } from '@/lib/supabase/service'
import { ShareReceiptPage } from '@/components/executeos/share-receipt-page'

/**
 * Public shareable receipt page
 * No authentication required
 */
export default async function ShareGoalPage({
  params,
}: {
  params: { id: string }
}) {
  const supabase = createServiceClient()

  // Get goal (public or with share token)
  const { data: goal, error } = await supabase
    .from('goals')
    .select('*')
    .eq('id', params.id)
    .single()

  if (error || !goal) {
    notFound()
  }

  // Only show if goal is public
  if (!goal.public) {
    notFound()
  }

  // Get metrics
  const { data: metrics } = await supabase
    .from('outcome_metrics')
    .select('*')
    .eq('goal_id', params.id)

  // Get key events (top 20 for highlights)
  const { data: events } = await supabase
    .from('execution_events')
    .select('*')
    .eq('goal_id', params.id)
    .in('kind', ['result', 'metric', 'plan_step_completed', 'execution_completed'])
    .order('ts', { ascending: false })
    .limit(20)

  return (
    <ShareReceiptPage
      goal={goal}
      metrics={metrics || []}
      events={events || []}
    />
  )
}
