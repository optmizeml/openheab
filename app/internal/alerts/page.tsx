/**
 * INTERNAL ALERTS PAGE — Production alerts dashboard
 * 
 * Minimal table showing alerts by severity.
 * No charts, no marketing copy.
 */

import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

export const dynamic = 'force-dynamic'

interface Alert {
  id: string
  severity: 'critical' | 'warning' | 'info'
  title: string
  guidance: string
  started_at: string
  key: string
  org_id?: string
  provider?: string
}

async function fetchAlerts(): Promise<Alert[]> {
  const secret = process.env.INTERNAL_TELEMETRY_SECRET || process.env.CRON_SECRET
  if (!secret) {
    return []
  }

  try {
    const response = await fetch(`${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/internal/telemetry/alerts`, {
      headers: {
        Authorization: `Bearer ${secret}`,
      },
      cache: 'no-store',
    })

    if (!response.ok) {
      return []
    }

    const data = await response.json()
    return data.alerts || []
  } catch {
    return []
  }
}

export default async function AlertsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    notFound()
  }

  // Check if user is admin (simple check - adjust based on your auth model)
  const { data: orgMember } = await supabase
    .from('organization_members')
    .select('role')
    .eq('user_id', user.id)
    .maybeSingle()

  // For now, allow any authenticated user (adjust based on your requirements)
  const alerts = await fetchAlerts()

  const severityColors = {
    critical: 'text-red-600 bg-red-50 border-red-200',
    warning: 'text-amber-600 bg-amber-50 border-amber-200',
    info: 'text-blue-600 bg-blue-50 border-blue-200',
  }

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-6xl mx-auto">
        <h1 className="text-2xl font-semibold text-slate-900 mb-6">Production Alerts</h1>

        <div className="bg-white rounded-lg shadow-sm border border-slate-200">
          {alerts.length === 0 ? (
            <div className="p-6 text-sm text-slate-600">No active alerts</div>
          ) : (
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-slate-700">Severity</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-slate-700">Title</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-slate-700">Guidance</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-slate-700">Started</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {alerts.map((alert) => (
                  <tr key={alert.id}>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium border ${severityColors[alert.severity]}`}>
                        {alert.severity}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-900">{alert.title}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{alert.guidance}</td>
                    <td className="px-4 py-3 text-sm text-slate-500">
                      {new Date(alert.started_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}
