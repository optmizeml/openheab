/**
 * V14 — Assist Mode: pairing and devices
 * Pairing instructions, create code, list devices, toggle allow actions.
 */

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { AssistClient } from '@/components/assist/AssistClient'

export const dynamic = 'force-dynamic'

export default async function AssistPage() {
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
  if (!orgId) redirect('/auth/login')

  return (
    <main className="min-h-screen bg-white pb-8">
      <div className="mx-auto max-w-lg px-4 pt-6">
        <h1 className="text-lg font-semibold text-slate-900">Assist</h1>
        <p className="mt-1 text-sm text-slate-600">Pair your desktop app. Watch-only by default.</p>
        <AssistClient orgId={orgId} />
      </div>
    </main>
  )
}
