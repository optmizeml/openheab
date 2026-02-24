export const dynamic = 'force-dynamic'
/**
 * Account Page
 * Minimal: plan, usage, billing, integrations
 */

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { AccountPageContent } from '@/components/executeos/account-page'
import { DiagnosticsDrawer } from '@/components/executeos/diagnostics-drawer'

export default async function AccountPage({
  searchParams,
}: {
  searchParams?: { debug?: string }
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/auth/login')
  }

  // Get user plan
  const { data: plan } = await supabase
    .from('user_plans')
    .select('*')
    .eq('user_id', user.id)
    .single()

  // Get subscription (any status: active, trialing, past_due, canceled)
  const { data: subscription } = await supabase
    .from('user_subscriptions')
    .select('plan_id, status, current_period_start, current_period_end, stripe_subscription_id, stripe_customer_id')
    .eq('user_id', user.id)
    .single()

  // Get usage
  const { data: usage } = await supabase
    .from('daily_execution_counts')
    .select('*')
    .eq('user_id', user.id)
    .order('date', { ascending: false })
    .limit(1)
    .single()

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:pl-72">
      <AccountPageContent
        user={user}
        plan={plan}
        subscription={subscription}
        usage={usage}
      />
      {searchParams?.debug === '1' && <DiagnosticsDrawer />}
    </div>
  )
}
