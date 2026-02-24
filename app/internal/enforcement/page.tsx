/**
 * EEL — Internal enforcement dashboard (last 50 violations)
 * For debugging during launch. Link to deliveries per org when available.
 */

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'

export default async function InternalEnforcementPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/auth/login')
  }

  const { data: violations } = await supabase
    .from('operational_violations')
    .select('id, organization_id, external_system, workflow_name, subject_type, subject_fingerprint, risk_level, status, created_at')
    .order('created_at', { ascending: false })
    .limit(50)

  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-6xl mx-auto">
        <h1 className="text-3xl font-bold text-slate-900 mb-2">EEL — Operational Violations</h1>
        <p className="text-slate-600 mb-6">
          Last 50 violations. For delivery queue and org-level data, use org deliveries API.
        </p>
        <div className="mb-4">
          <Link
            href="/internal"
            className="text-sm text-blue-600 hover:underline"
          >
            ← Internal
          </Link>
          {' · '}
          <a
            href="/api/org/__placeholder__/deliveries?limit=20"
            className="text-sm text-blue-600 hover:underline"
          >
            Deliveries (replace __placeholder__ with org id)
          </a>
        </div>
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-slate-50">
                <th className="text-left p-3">Created</th>
                <th className="text-left p-3">Org</th>
                <th className="text-left p-3">System</th>
                <th className="text-left p-3">Workflow</th>
                <th className="text-left p-3">Subject</th>
                <th className="text-left p-3">Risk</th>
                <th className="text-left p-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {(violations ?? []).map((v: any) => (
                <tr key={v.id} className="border-b border-slate-100">
                  <td className="p-3 text-slate-600">
                    {v.created_at ? new Date(v.created_at).toISOString().slice(0, 19).replace('T', ' ') : '—'}
                  </td>
                  <td className="p-3 font-mono text-xs">{v.organization_id ?? '—'}</td>
                  <td className="p-3">{v.external_system ?? '—'}</td>
                  <td className="p-3">{v.workflow_name ?? '—'}</td>
                  <td className="p-3 text-slate-600">
                    {v.subject_type}/{String(v.subject_fingerprint ?? '').slice(0, 8)}…
                  </td>
                  <td className="p-3">{v.risk_level ?? '—'}</td>
                  <td className="p-3">{v.status ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {(!violations || violations.length === 0) && (
          <p className="text-slate-500 mt-4">No violations in the last 50.</p>
        )}
      </div>
    </div>
  )
}
