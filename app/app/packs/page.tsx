/**
 * V13.7 — Packs UI. Install flow from query param ?install=<code>&src=public.
 */

import { Suspense } from 'react'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { PacksPageClient } from './packs-page-client'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export default async function PacksPage() {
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

  return (
    <main className="min-h-screen bg-white p-4 sm:p-6 max-w-lg mx-auto">
      <h1 className="text-lg font-medium text-slate-900 mb-4">Starter packs</h1>
      <Suspense fallback={<p className="text-sm text-slate-500">Loading…</p>}>
        <PacksPageClient orgId={orgId} />
      </Suspense>
    </main>
  )
}
