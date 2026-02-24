/**
 * PHASE 3: System Status Page
 * 
 * Display system incidents transparently
 */

import { getActiveIncidents, getRecentIncidents } from '@/lib/enterprise/incidents'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { AlertTriangle, CheckCircle2, Clock } from 'lucide-react'

export default async function StatusPage() {
  const activeIncidents = await getActiveIncidents()
  const recentIncidents = await getRecentIncidents(20)
  
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-900 mb-2">System Status</h1>
          <p className="text-slate-600">Transparency, not marketing</p>
        </div>

        {/* Current Status */}
        <Card className="mb-6 border-0 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {activeIncidents.length === 0 ? (
                <>
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  All Systems Operational
                </>
              ) : (
                <>
                  <AlertTriangle className="h-5 w-5 text-amber-600" />
                  {activeIncidents.length} Active Incident{activeIncidents.length !== 1 ? 's' : ''}
                </>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {activeIncidents.length === 0 ? (
              <p className="text-slate-600">No known issues at this time.</p>
            ) : (
              <div className="space-y-4">
                {activeIncidents.map((incident) => (
                  <div key={incident.id} className="p-4 bg-amber-50 rounded-lg border border-amber-200">
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <h3 className="font-semibold text-amber-900">{incident.type}</h3>
                        {incident.affectedDomain && (
                          <p className="text-sm text-amber-700">Domain: {incident.affectedDomain}</p>
                        )}
                      </div>
                      <Badge
                        variant="outline"
                        className={
                          incident.impactLevel === 'high'
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : incident.impactLevel === 'medium'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-blue-50 text-blue-700 border-blue-200'
                        }
                      >
                        {incident.impactLevel}
                      </Badge>
                    </div>
                    <p className="text-sm text-amber-800">{incident.description}</p>
                    <p className="text-xs text-amber-600 mt-2">
                      Started: {new Date(incident.startedAt).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Incidents */}
        {recentIncidents.length > 0 && (
          <Card className="border-0 shadow-lg">
            <CardHeader>
              <CardTitle>Recent Incidents</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {recentIncidents.map((incident) => (
                  <div
                    key={incident.id}
                    className="flex items-start justify-between p-3 bg-slate-50 rounded-lg"
                  >
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <h4 className="font-medium text-slate-900">{incident.type}</h4>
                        {incident.resolvedAt ? (
                          <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">
                            Resolved
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                            Active
                          </Badge>
                        )}
                      </div>
                      <p className="text-sm text-slate-600">{incident.description}</p>
                      <div className="flex items-center gap-4 mt-2 text-xs text-slate-500">
                        <span>
                          Started: {new Date(incident.startedAt).toLocaleString()}
                        </span>
                        {incident.resolvedAt && (
                          <span>
                            Resolved: {new Date(incident.resolvedAt).toLocaleString()}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
