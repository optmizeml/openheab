/**
 * ExecutionOS v3.2 — Usage summary. Four numbers only. No charts. INTERNAL_UI.
 */

import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { redirect } from 'next/navigation'
import { getOrganizationUsage } from '@/lib/monetization/usage-limits'

export const dynamic = 'force-dynamic'

function currentMonthKey(): string {
  const d = new Date()
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

export default async function SettingsUsagePage() {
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
  if (!orgId) {
    return (
      <main className="min-h-screen bg-white p-4 max-w-lg mx-auto">
        <p className="text-base font-medium text-slate-900 mb-4">Usage</p>
        <p className="text-sm text-slate-500">No organization.</p>
      </main>
    )
  }

  const usage = await getOrganizationUsage(supabase, orgId)
  let stability: number | null = null
  try {
    const service = createServiceClient()
    const month = currentMonthKey()
    const { data: latency } = await service
      .from('clearing_latency_metrics')
      .select('avg_latency_ms')
      .eq('organization_id', orgId)
      .eq('month', month)
      .maybeSingle()
    if (latency?.avg_latency_ms != null) {
      stability = Math.round(Math.max(0, 1 - Number(latency.avg_latency_ms) / 1000) * 100)
    }
  } catch {
    // optional metric
  }

  const monthly = usage.subjects_cleared
  const drift = usage.drift_events
  const reliance = 0

  return (
    <main className="min-h-screen bg-white p-4 max-w-lg mx-auto">
      <p className="text-base font-medium text-slate-900 mb-4">Usage</p>
      <ul className="space-y-3 text-sm">
        <li className="flex justify-between">
          <span className="text-slate-600">Monthly subjects cleared</span>
          <span className="font-medium text-slate-900">{monthly}</span>
        </li>
        <li className="flex justify-between">
          <span className="text-slate-600">Drift events</span>
          <span className="font-medium text-slate-900">{drift}</span>
        </li>
        <li className="flex justify-between">
          <span className="text-slate-600">Reliance upgrades</span>
          <span className="font-medium text-slate-900">{reliance}</span>
        </li>
        <li className="flex justify-between">
          <span className="text-slate-600">Average stability</span>
          <span className="font-medium text-slate-900">{stability != null ? `${stability}%` : '—'}</span>
        </li>
      </ul>
    </main>
  )
}
