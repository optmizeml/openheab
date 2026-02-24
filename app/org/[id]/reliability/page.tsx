/**
 * PHASE 6: Domain Reliability Panel
 * 
 * For each connected site show:
 * - success rate
 * - last failure
 * - last manual assist
 * - average time
 */

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { requireOrganizationPermission } from '@/lib/organizations/permissions'
import { getDomainReliability } from '@/lib/enterprise/domain-reliability'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { CheckCircle2, XCircle, Clock, AlertCircle } from 'lucide-react'

interface PageProps {
  params: {
    id: string
  }
}

export default async function DomainReliabilityPage({ params }: PageProps) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  if (!user) {
    redirect('/auth/login')
  }
  
  // Check permission
  try {
    await requireOrganizationPermission(user.id, params.id, 'canViewActivity')
  } catch {
    redirect('/app')
  }
  
  const metrics = await getDomainReliability(params.id)
  
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-900 mb-2">Domain Reliability</h1>
          <p className="text-slate-600">Measured reliability per connected site</p>
        </div>

        {metrics.length === 0 ? (
          <Card className="border-0 shadow-lg">
            <CardContent className="py-12 text-center">
              <p className="text-slate-600">No domain reliability data yet</p>
              <p className="text-sm text-slate-500 mt-2">Reliability metrics will appear as runs complete</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {metrics.map((metric) => (
              <Card key={metric.domain} className="border-0 shadow-lg">
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
                    <span>{metric.domain}</span>
                    <Badge
                      variant="outline"
                      className={
                        metric.successRate >= 90
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : metric.successRate >= 70
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-red-50 text-red-700 border-red-200'
                      }
                    >
                      {metric.successRate.toFixed(1)}% success
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="p-3 bg-emerald-50 rounded-lg">
                      <div className="flex items-center gap-2 mb-1">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        <span className="text-xs text-emerald-700">Success</span>
                      </div>
                      <div className="text-2xl font-bold text-emerald-900">
                        {metric.successCount}
                      </div>
                      {metric.lastSuccessAt && (
                        <div className="text-xs text-emerald-600 mt-1">
                          {new Date(metric.lastSuccessAt).toLocaleDateString()}
                        </div>
                      )}
                    </div>

                    <div className="p-3 bg-red-50 rounded-lg">
                      <div className="flex items-center gap-2 mb-1">
                        <XCircle className="h-4 w-4 text-red-600" />
                        <span className="text-xs text-red-700">Failures</span>
                      </div>
                      <div className="text-2xl font-bold text-red-900">
                        {metric.failureCount}
                      </div>
                      {metric.lastFailureAt && (
                        <div className="text-xs text-red-600 mt-1">
                          {new Date(metric.lastFailureAt).toLocaleDateString()}
                        </div>
                      )}
                    </div>

                    <div className="p-3 bg-amber-50 rounded-lg">
                      <div className="flex items-center gap-2 mb-1">
                        <AlertCircle className="h-4 w-4 text-amber-600" />
                        <span className="text-xs text-amber-700">Manual Assist</span>
                      </div>
                      <div className="text-2xl font-bold text-amber-900">
                        {metric.manualAssistCount}
                      </div>
                      {metric.lastManualAssistAt && (
                        <div className="text-xs text-amber-600 mt-1">
                          {new Date(metric.lastManualAssistAt).toLocaleDateString()}
                        </div>
                      )}
                    </div>

                    <div className="p-3 bg-blue-50 rounded-lg">
                      <div className="flex items-center gap-2 mb-1">
                        <Clock className="h-4 w-4 text-blue-600" />
                        <span className="text-xs text-blue-700">Avg Time</span>
                      </div>
                      <div className="text-2xl font-bold text-blue-900">
                        {metric.averageDurationMs
                          ? `${Math.round(metric.averageDurationMs / 1000)}s`
                          : '—'}
                      </div>
                      <div className="text-xs text-blue-600 mt-1">
                        {metric.totalRuns} total runs
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
