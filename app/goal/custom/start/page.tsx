export const dynamic = 'force-dynamic'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { CustomGoalStartForm } from '@/components/executeos/custom-goal-start'

export default async function CustomGoalStartPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/auth/login')
  }

  // Check if user can access custom goals
  const { data: completedGoals } = await supabase
    .from('goals')
    .select('id')
    .eq('user_id', user.id)
    .in('status', ['completed'])
    .limit(1)

  const { data: subscription } = await supabase
    .from('user_subscriptions')
    .select('plan_id, status')
    .eq('user_id', user.id)
    .eq('status', 'active')
    .single()

  const hasCompletedGoal = completedGoals && completedGoals.length > 0
  const hasPaidPlan = subscription && subscription.plan_id !== 'free'

  if (!hasCompletedGoal && !hasPaidPlan) {
    redirect('/?error=custom_goals_locked')
  }

  return <CustomGoalStartForm />
}
