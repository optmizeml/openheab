export const dynamic = 'force-dynamic'
/**
 * Responsibility Detail Page
 * The core product surface: QUEUE → TIMELINE → RECEIPTS
 */

import { createClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import { ResponsibilityDetail } from '@/components/executeos/responsibility-detail'

export default async function ResponsibilityPage({
  params,
}: {
  params: { id: string }
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/auth/login')
  }

  // Get goal
  const { data: goal } = await supabase
    .from('goals')
    .select('*')
    .eq('id', params.id)
    .eq('user_id', user.id)
    .single()

  if (!goal) {
    notFound()
  }

  // Get responsibility
  const { data: responsibility } = await supabase
    .from('responsibilities')
    .select('*')
    .eq('goal_id', goal.id)
    .single()

  // Get initial metrics
  const { data: metrics } = await supabase
    .from('outcome_metrics')
    .select('*')
    .eq('goal_id', goal.id)

  // Get initial events (last 50)
  const { data: events } = await supabase
    .from('execution_events')
    .select('*')
    .eq('goal_id', goal.id)
    .order('ts', { ascending: false })
    .limit(50)

  // Get deliverables
  const { data: deliverables } = await supabase
    .from('deliverables')
    .select('*')
    .eq('goal_id', goal.id)
    .order('created_at', { ascending: false })

  return (
    <ResponsibilityDetail
      goal={goal}
      responsibility={responsibility || null}
      initialMetrics={metrics || []}
      initialEvents={events || []}
      initialDeliverables={deliverables || []}
    />
  )
}
