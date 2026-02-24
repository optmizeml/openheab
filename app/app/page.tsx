export const dynamic = 'force-dynamic'
/**
 * App Home — Solo: Jarvis. Business/enterprise: Chat interface.
 */

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { ChatInterface } from '@/components/executeos/chat-interface'
import { checkGracePeriodExpiry } from '@/lib/billing/grace-period'
import { isSoloMode } from '@/lib/org/v7-profile-type'

export default async function AppHomePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/auth/login')
  }

  const { data: member } = await supabase
    .from('organization_members')
    .select('organization_id')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()

  const orgId = (member as { organization_id?: string } | null)?.organization_id
  if (orgId && (await isSoloMode(supabase, orgId))) {
    redirect('/app/jarvis')
  }

  // PHASE 5: Check grace period expiry
  await checkGracePeriodExpiry(user.id)

  const { data: plan } = await supabase
    .from('user_plans')
    .select('*')
    .eq('user_id', user.id)
    .single()

  const { data: subscription } = await supabase
    .from('user_subscriptions')
    .select('*')
    .eq('user_id', user.id)
    .eq('status', 'active')
    .single()

  const { data: usage } = await supabase
    .from('daily_execution_counts')
    .select('*')
    .eq('user_id', user.id)
    .order('date', { ascending: false })
    .limit(1)
    .single()

  return (
    <ChatInterface
      userId={user.id}
      user={user}
      plan={plan}
      subscription={subscription}
      usage={usage}
    />
  )
}
