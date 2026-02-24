export const dynamic = 'force-dynamic'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { RunTraceView } from '@/components/executeos/run-trace-view'

export default async function GoalTracePage({
  params,
}: {
  params: { id: string }
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: goal } = await supabase
    .from('goals')
    .select('id')
    .eq('id', params.id)
    .eq('user_id', user.id)
    .single()
  if (!goal) redirect('/app')

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <RunTraceView goalId={params.id} />
    </div>
  )
}
