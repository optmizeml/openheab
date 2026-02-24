export const dynamic = 'force-dynamic'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getMetrics } from '@/lib/observability/metrics'
import { StatusContent } from '@/components/admin/status-content'

export default async function StatusPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/auth/login')
  }

  // Get metrics (last 24 hours)
  const metrics = await getMetrics(undefined, undefined, 24)

  // Get OAuth connections status
  const { data: connections } = await supabase
    .from('oauth_connections')
    .select('provider, email, connected_at, token_expires_at')
    .eq('user_id', user.id)

  // Get recent errors
  const { data: recentErrors } = await supabase
    .from('metrics')
    .select('*')
    .eq('status', 'error')
    .order('created_at', { ascending: false })
    .limit(10)

  return (
    <StatusContent
      metrics={metrics}
      connections={connections || []}
      recentErrors={recentErrors || []}
    />
  )
}
