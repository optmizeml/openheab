/**
 * PHASE 6: Integration UI
 * Generate API keys, webhooks, usage logs.
 * Phase 16: Operational dependencies detected (factual only).
 */

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { requireOrganizationPermission } from '@/lib/organizations/permissions'
import { IntegrationsClient } from '@/components/organizations/integrations-client'
import { listDependencies } from '@/lib/network/dependencies'

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function IntegrationsPage({ params }: PageProps) {
  const { id: organizationId } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/auth/login')
  }

  try {
    await requireOrganizationPermission(user.id, organizationId, 'canManageBilling')
  } catch {
    redirect('/app')
  }

  const { data: org } = await supabase
    .from('organizations')
    .select('name')
    .eq('id', organizationId)
    .single()

  let dependencies: Awaited<ReturnType<typeof listDependencies>> = []
  try {
    dependencies = await listDependencies(supabase, organizationId)
  } catch {
    // best-effort
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-900 mb-2">Integrations</h1>
          <p className="text-slate-600">{org?.name || 'Workspace'} API & Webhooks</p>
        </div>

        {dependencies.length > 0 && (
          <section className="mb-8 rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="text-lg font-medium text-slate-800 mb-2">Operational dependencies detected</h2>
            <p className="text-sm text-slate-600 mb-3">
              Your system and theirs now exchange finalized outcomes regularly.
            </p>
            <ul className="text-sm text-slate-600 space-y-1">
              {dependencies.slice(0, 20).map((d, i) => (
                <li key={i}>
                  {d.counterparty} — {d.strength} · last {d.last_seen ? new Date(d.last_seen).toLocaleDateString() : '—'}
                  {d.manual_work_avoided_estimate != null && ` · ~${d.manual_work_avoided_estimate} checks avoided`}
                </li>
              ))}
            </ul>
          </section>
        )}

        <IntegrationsClient organizationId={organizationId} />
      </div>
    </div>
  )
}
