/**
 * V13.4 — Routines list. V13.5 — Share button + install from link.
 */

import { Suspense } from 'react'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { redirect } from 'next/navigation'
import { RoutinesListClient } from '@/components/routines/routines-list-client'

export const dynamic = 'force-dynamic'

export default async function RoutinesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: member } = await supabase
    .from('organization_members')
    .select('organization_id')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()

  const orgId = (member as { organization_id?: string } | null)?.organization_id
  if (!orgId) redirect('/app')

  const service = createServiceClient()
  const { data: routines } = await service
    .from('operator_routines')
    .select('id, routine_type, schedule, active, last_outcome, next_run_at')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false })
    .limit(10)

  const list = (routines ?? []) as Array<{
    id: string
    routine_type: string
    schedule: string
    active: boolean
    last_outcome: string | null
    next_run_at: string | null
  }>

  return (
    <main className="min-h-screen bg-white p-4 sm:p-6 max-w-lg mx-auto">
      <h1 className="text-lg font-medium text-slate-900 mb-4">Routines</h1>
      <Suspense fallback={<p className="text-sm text-slate-500">Loading…</p>}>
        <RoutinesListClient orgId={orgId} list={list} />
      </Suspense>
    </main>
  )
}
