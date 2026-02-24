/**
 * INTERNAL — Operational Telemetry Dashboard
 * Admin-only view of execution metrics
 */

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function TelemetryPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/auth/login')
  }

  // Admin check
  const adminEmails = (process.env.ADMIN_EMAILS || '').split(',').map(e => e.trim()).filter(Boolean)
  const firstAdminEmail = process.env.FIRST_ADMIN_EMAIL
  const isAdmin = adminEmails.includes(user.email || '') || user.email === firstAdminEmail

  if (!isAdmin) {
    redirect('/home')
  }

  // Fetch telemetry data
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'
  const telemetrySecret = process.env.INTERNAL_TELEMETRY_SECRET || process.env.CRON_SECRET || ''
  
  let telemetryData: any = null
  try {
    const res = await fetch(`${baseUrl}/api/internal/telemetry/execution`, {
      headers: {
        Authorization: `Bearer ${telemetrySecret}`,
      },
      cache: 'no-store',
    })
    if (res.ok) {
      telemetryData = await res.json()
    }
  } catch {
    // Best-effort
  }

  return (
    <div className="min-h-screen bg-white p-8">
      <div className="max-w-6xl mx-auto">
        <h1 className="text-2xl font-normal text-slate-900 mb-8">Operational Telemetry</h1>

        {telemetryData ? (
          <div className="space-y-8">
            <div>
              <h2 className="text-lg font-medium text-slate-900 mb-4">Pairing Sessions (7d)</h2>
              <table className="w-full border border-slate-200">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-2 text-left text-sm">Status</th>
                    <th className="px-4 py-2 text-right text-sm">Count</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="px-4 py-2 text-sm">Created</td>
                    <td className="px-4 py-2 text-right text-sm">{telemetryData.pairing_sessions.created}</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-sm">Claimed</td>
                    <td className="px-4 py-2 text-right text-sm">{telemetryData.pairing_sessions.claimed}</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-sm">Expired</td>
                    <td className="px-4 py-2 text-right text-sm">{telemetryData.pairing_sessions.expired}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div>
              <h2 className="text-lg font-medium text-slate-900 mb-4">Execute Decisions (7d)</h2>
              <table className="w-full border border-slate-200">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-2 text-left text-sm">Decision</th>
                    <th className="px-4 py-2 text-right text-sm">Count</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="px-4 py-2 text-sm">Enqueued</td>
                    <td className="px-4 py-2 text-right text-sm">{telemetryData.execute_decisions.enqueued}</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-sm">Executed</td>
                    <td className="px-4 py-2 text-right text-sm">{telemetryData.execute_decisions.executed}</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-sm">Skipped</td>
                    <td className="px-4 py-2 text-right text-sm">{telemetryData.execute_decisions.skipped}</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-sm">Blocked</td>
                    <td className="px-4 py-2 text-right text-sm">{telemetryData.execute_decisions.blocked}</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-sm">Manual Login</td>
                    <td className="px-4 py-2 text-right text-sm">{telemetryData.execute_decisions.manual_login}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div>
              <h2 className="text-lg font-medium text-slate-900 mb-4">Connector Execution (7d)</h2>
              <table className="w-full border border-slate-200">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-2 text-left text-sm">Status</th>
                    <th className="px-4 py-2 text-right text-sm">Count</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="px-4 py-2 text-sm">OK</td>
                    <td className="px-4 py-2 text-right text-sm">{telemetryData.connector_execution.ok}</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-sm">Failed</td>
                    <td className="px-4 py-2 text-right text-sm">{telemetryData.connector_execution.fail}</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 text-sm">Throttled</td>
                    <td className="px-4 py-2 text-right text-sm">{telemetryData.connector_execution.throttled}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div>
              <h2 className="text-lg font-medium text-slate-900 mb-4">Top Failure Reasons (24h)</h2>
              <table className="w-full border border-slate-200">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-2 text-left text-sm">Reason</th>
                    <th className="px-4 py-2 text-right text-sm">Count</th>
                  </tr>
                </thead>
                <tbody>
                  {telemetryData.top_failure_reasons_24h.map((r: { reason: string; count: number }) => (
                    <tr key={r.reason}>
                      <td className="px-4 py-2 text-sm">{r.reason}</td>
                      <td className="px-4 py-2 text-right text-sm">{r.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-600">Telemetry data unavailable</p>
        )}
      </div>
    </div>
  )
}
