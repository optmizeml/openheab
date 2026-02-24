/**
 * NPE — Org integration health: per workflow required/gate/compliant, fix snippets, last violations.
 */

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { requireOrganizationPermission } from '@/lib/organizations/permissions'
import { CopySnippet } from './copy-snippet'

interface PageProps {
  params: { id: string }
}

export default async function OrgIntegrationsHealthPage({ params }: PageProps) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  try {
    await requireOrganizationPermission(user.id, params.id, 'canViewActivity')
  } catch {
    redirect('/app')
  }

  const orgId = params.id
  const { data: org } = await supabase.from('organizations').select('name').eq('id', orgId).single()

  const [
    { data: complianceRows },
    { data: violations },
  ] = await Promise.all([
    supabase
      .from('workflow_compliance_status')
      .select('system, workflow_name, required, gate_mode, compliant, noncompliance_count_30d, last_violation_id, last_seen_at')
      .eq('organization_id', orgId)
      .order('system')
      .order('workflow_name'),
    supabase
      .from('operational_violations')
      .select('id, external_system, workflow_name, risk_level, status, created_at')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false })
      .limit(10),
  ])

  const failures = (complianceRows ?? []).filter((r: any) => !r.compliant)
  const lastViolations = violations ?? []

  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-5xl mx-auto">
        <div className="mb-4">
          <Link href={`/org/${orgId}/integrations`} className="text-sm text-blue-600 hover:underline">← Integrations</Link>
        </div>
        <h1 className="text-3xl font-bold text-slate-900 mb-2">Integration Health</h1>
        <p className="text-slate-600 mb-6">{org?.name || 'Workspace'} — ExecutionOS requirement & compliance</p>

        <h2 className="text-lg font-semibold mb-2">Per workflow</h2>
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white mb-8">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-slate-50">
                <th className="text-left p-3">System</th>
                <th className="text-left p-3">Workflow</th>
                <th className="text-left p-3">Required</th>
                <th className="text-left p-3">Gate mode</th>
                <th className="text-left p-3">Compliant</th>
                <th className="text-left p-3">Noncompliance 30d</th>
                <th className="text-left p-3">Fix</th>
              </tr>
            </thead>
            <tbody>
              {(complianceRows ?? []).map((r: any, i: number) => (
                <tr key={i} className="border-b">
                  <td className="p-3">{r.system}</td>
                  <td className="p-3">{r.workflow_name}</td>
                  <td className="p-3">{r.required ? 'Yes' : 'No'}</td>
                  <td className="p-3">{r.gate_mode ? 'Yes' : 'No'}</td>
                  <td className="p-3">{r.compliant ? 'Yes' : 'No'}</td>
                  <td className="p-3">{r.noncompliance_count_30d}</td>
                  <td className="p-3">
                    {r.required && r.gate_mode && (
                      <CopySnippet system={r.system} workflow={r.workflow_name} orgId={orgId} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {(!complianceRows || complianceRows.length === 0) && (
            <div className="p-6 text-slate-500 text-center">No workflow compliance data yet.</div>
          )}
        </div>

        <h2 className="text-lg font-semibold mb-2">Last 10 compliance failures</h2>
        <div className="rounded-lg border border-slate-200 bg-white mb-8 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-slate-50">
                <th className="text-left p-3">System</th>
                <th className="text-left p-3">Workflow</th>
                <th className="text-left p-3">Noncompliance 30d</th>
                <th className="text-left p-3">Last seen</th>
              </tr>
            </thead>
            <tbody>
              {failures.slice(0, 10).map((r: any, i: number) => (
                <tr key={i} className="border-b">
                  <td className="p-3">{r.system}</td>
                  <td className="p-3">{r.workflow_name}</td>
                  <td className="p-3">{r.noncompliance_count_30d}</td>
                  <td className="p-3">{r.last_seen_at ? new Date(r.last_seen_at).toLocaleString() : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {failures.length === 0 && (
            <div className="p-6 text-slate-500 text-center">No compliance failures.</div>
          )}
        </div>

        <h2 className="text-lg font-semibold mb-2">Last 10 violations</h2>
        <div className="rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-slate-50">
                <th className="text-left p-3">System</th>
                <th className="text-left p-3">Workflow</th>
                <th className="text-left p-3">Risk</th>
                <th className="text-left p-3">Status</th>
                <th className="text-left p-3">Created</th>
              </tr>
            </thead>
            <tbody>
              {lastViolations.map((v: any) => (
                <tr key={v.id} className="border-b">
                  <td className="p-3">{v.external_system}</td>
                  <td className="p-3">{v.workflow_name}</td>
                  <td className="p-3">{v.risk_level}</td>
                  <td className="p-3">{v.status}</td>
                  <td className="p-3">{v.created_at ? new Date(v.created_at).toLocaleString() : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {lastViolations.length === 0 && (
            <div className="p-6 text-slate-500 text-center">No violations.</div>
          )}
        </div>
      </div>
    </div>
  )
}
