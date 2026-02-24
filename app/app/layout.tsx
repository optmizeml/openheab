export const dynamic = 'force-dynamic'
/**
 * App Layout
 * Global layout for authenticated app routes
 * Includes: top bar, status, STOP ALL, navigation
 */

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
// AppTopBar and AppSidebar removed - chat interface has its own header

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/auth/login')
  }

  // Get active goals count for status
  const { count: activeGoalsCount } = await supabase
    .from('goals')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .in('status', ['pending', 'running'])

  // Get blocked/paused count
  const { count: blockedCount } = await supabase
    .from('goals')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .eq('status', 'paused')

  // Get approvals count
  const { data: approvalEvents } = await supabase
    .from('execution_events')
    .select('id', { count: 'exact', head: true })
    .eq('kind', 'assisted_execute_ready')
    .eq('goal_id', (await supabase.from('goals').select('id').eq('user_id', user.id).limit(1)).data?.[0]?.id || '')

  const needsInput = (blockedCount || 0) > 0 || (approvalEvents?.length || 0) > 0

  // For chat-first experience, remove top bar and sidebar
  // Chat interface has its own header
  return (
    <div className="min-h-screen bg-slate-50">
      <main className="flex-1">
        {children}
      </main>
    </div>
  )
}
