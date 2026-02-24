/**
 * NPE — Propagation dashboard: required workflows, trending, noncompliant orgs, pressure.
 */

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'

export default async function InternalPropagationPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/auth/login')

  const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()

  const [
    { data: workflows },
    { data: compliance },
    { data: events },
    { data: gateViolations },
  ] = await Promise.all([
    supabase.from('verified_workflows').select('system_name, workflow_name, default_required, default_gate_mode').order('system_name'),
    supabase.from('workflow_compliance_status').select('organization_id, system, workflow_name, required, gate_mode, compliant, noncompliance_count_30d').eq('compliant', false),
    supabase.from('network_acceptance_events').select('subject_type, prevented_manual_reviews, prevented_disputes').gte('created_at', since7d),
    supabase.from('operational_violations').select('id').eq('risk_level', 'critical').gte('created_at', since7d),
  ])

  const requiredWorkflows = (workflows ?? []).filter((w: any) => w.default_required || w.default_gate_mode)
  const noncompliantOrgs = new Set((compliance ?? []).map((c: any) => c.organization_id))
  const totalPreventedManual = (events ?? []).reduce((s: number, e: any) => s + (e.prevented_manual_reviews ?? 0), 0)
  const totalPreventedDisputes = (events ?? []).reduce((s: number, e: any) => s + (e.prevented_disputes ?? 0), 0)
  const gateViolationCount = gateViolations?.length ?? 0

  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-6xl mx-auto">
        <h1 className="text-3xl font-bold text-slate-900 mb-2">NPE — Propagation Dashboard</h1>
        <p className="text-slate-600 mb-6">
          Workflows becoming ExecutionOS-required; compliance and pressure metrics.
        </p>
        <div className="mb-4">
          <Link href="/internal" className="text-sm text-blue-600 hover:underline">← Internal</Link>
          {' · '}
          <Link href="/internal/enforcement" className="text-sm text-blue-600 hover:underline">Enforcement</Link>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <div className="bg-white rounded-lg border p-4">
            <div className="text-2xl font-bold text-slate-900">{requiredWorkflows.length}</div>
            <div className="text-sm text-slate-600">Required workflows (default)</div>
          </div>
          <div className="bg-white rounded-lg border p-4">
            <div className="text-2xl font-bold text-slate-900">{noncompliantOrgs.size}</div>
            <div className="text-sm text-slate-600">Noncompliant orgs</div>
          </div>
          <div className="bg-white rounded-lg border p-4">
            <div className="text-2xl font-bold text-slate-900">{totalPreventedManual}</div>
            <div className="text-sm text-slate-600">Prevented manual reviews (7d)</div>
          </div>
          <div className="bg-white rounded-lg border p-4">
            <div className="text-2xl font-bold text-slate-900">{totalPreventedDisputes}</div>
            <div className="text-sm text-slate-600">Prevented disputes (7d)</div>
          </div>
          <div className="bg-white rounded-lg border p-4">
            <div className="text-2xl font-bold text-slate-900">{gateViolationCount}</div>
            <div className="text-sm text-slate-600">Gate violations (7d)</div>
          </div>
        </div>

        <h2 className="text-lg font-semibold mb-2">Workflows with default_required / default_gate_mode</h2>
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white mb-8">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-slate-50">
                <th className="text-left p-3">System</th>
                <th className="text-left p-3">Workflow</th>
                <th className="text-left p-3">Default required</th>
                <th className="text-left p-3">Default gate</th>
              </tr>
            </thead>
            <tbody>
              {requiredWorkflows.slice(0, 20).map((w: any, i: number) => (
                <tr key={i} className="border-b">
                  <td className="p-3">{w.system_name}</td>
                  <td className="p-3">{w.workflow_name}</td>
                  <td className="p-3">{w.default_required ? 'Yes' : 'No'}</td>
                  <td className="p-3">{w.default_gate_mode ? 'Yes' : 'No'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h2 className="text-lg font-semibold mb-2">Noncompliant status (sample)</h2>
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-slate-50">
                <th className="text-left p-3">Org</th>
                <th className="text-left p-3">System</th>
                <th className="text-left p-3">Workflow</th>
                <th className="text-left p-3">Required</th>
                <th className="text-left p-3">Gate</th>
                <th className="text-left p-3">Noncompliance 30d</th>
              </tr>
            </thead>
            <tbody>
              {(compliance ?? []).slice(0, 30).map((c: any, i: number) => (
                <tr key={i} className="border-b">
                  <td className="p-3 font-mono text-xs">{c.organization_id}</td>
                  <td className="p-3">{c.system}</td>
                  <td className="p-3">{c.workflow_name}</td>
                  <td className="p-3">{c.required ? 'Yes' : 'No'}</td>
                  <td className="p-3">{c.gate_mode ? 'Yes' : 'No'}</td>
                  <td className="p-3">{c.noncompliance_count_30d}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
