/**
 * PHASE 7: Internal Distribution Dashboard
 * 
 * Shows acquisition stats (internal only)
 */

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { getAcquisitionStats } from '@/lib/distribution/acquisition'

export default async function DistributionDashboard() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  // TODO: Add proper internal auth check
  if (!user) {
    redirect('/auth/login')
  }
  
  const stats = await getAcquisitionStats()
  
  // Get top incident pages by acquired users
  const { data: topIncidents } = await supabase
    .from('incident_pages')
    .select('id, prevented_category, acquired_users, view_count, share_count')
    .order('acquired_users', { ascending: false })
    .limit(10)
  
  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-4xl font-bold text-slate-900 mb-8">
          Self Distribution Metrics
        </h1>
        
        {/* Acquisition by Source */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Acquisition by Source</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              {Object.entries(stats.bySource).map(([source, count]) => (
                <div key={source} className="text-center p-4 bg-slate-50 rounded-lg">
                  <div className="text-3xl font-bold text-slate-900">{count}</div>
                  <div className="text-sm text-slate-600 capitalize mt-1">
                    {source.replace('_', ' ')}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 pt-4 border-t border-slate-200">
              <div className="text-center">
                <div className="text-4xl font-bold text-slate-900">{stats.total}</div>
                <div className="text-sm text-slate-600 mt-1">Total Acquired</div>
              </div>
            </div>
          </CardContent>
        </Card>
        
        {/* Top Incident Pages */}
        <Card>
          <CardHeader>
            <CardTitle>Top Incident Pages</CardTitle>
          </CardHeader>
          <CardContent>
            {topIncidents && topIncidents.length > 0 ? (
              <div className="space-y-3">
                {topIncidents.map((incident) => (
                  <div key={incident.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                    <div>
                      <p className="font-medium text-slate-900 capitalize">
                        {incident.prevented_category.replace('_', ' ')}
                      </p>
                      <p className="text-xs text-slate-600">
                        {incident.view_count} views, {incident.share_count} shares
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-bold text-emerald-900">
                        {incident.acquired_users || 0}
                      </div>
                      <p className="text-xs text-slate-600">acquired</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-slate-600">No incident pages yet</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
