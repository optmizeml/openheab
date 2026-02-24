/**
 * PHASE 7: Internal Activation Dashboard
 * 
 * Show funnel conversion, time to value median, top hesitation points
 * Readable in one glance
 */

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { getLatestActivationStats, getHesitationPoints } from '@/lib/analytics/funnel'

export default async function ActivationDashboard() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  // TODO: Add proper internal auth check
  // For now, require authenticated user
  if (!user) {
    redirect('/auth/login')
  }
  
  const stats = await getLatestActivationStats()
  const hesitationPoints = await getHesitationPoints()
  
  // Get time to value median
  const { data: metrics } = await supabase
    .from('activation_metrics')
    .select('seconds_to_value')
    .not('seconds_to_value', 'is', null)
  
  const timesToValue = (metrics || [])
    .map(m => m.seconds_to_value)
    .filter((t): t is number => t !== null && t !== undefined)
    .sort((a, b) => a - b)
  
  const medianTimeToValue = timesToValue.length > 0
    ? timesToValue[Math.floor(timesToValue.length / 2)]
    : null
  
  const medianFormatted = medianTimeToValue
    ? `${Math.floor(medianTimeToValue / 60)}m ${medianTimeToValue % 60}s`
    : 'N/A'
  
  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-4xl font-bold text-slate-900 mb-8">
          Activation Analytics
        </h1>
        
        {/* Time to Value */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Time to Value</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-slate-900">
              {medianFormatted}
            </div>
            <p className="text-sm text-slate-600 mt-2">
              Median time from account connection to first action completed
            </p>
          </CardContent>
        </Card>
        
        {/* Funnel Conversion */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Funnel Conversion</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {stats.map((step) => (
                <div key={step.step} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                  <div className="flex-1">
                    <p className="font-medium text-slate-900 capitalize">
                      {step.step.replace(/_/g, ' ')}
                    </p>
                    <p className="text-sm text-slate-600">
                      {step.usersEntered} entered → {step.usersCompleted} completed
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-bold text-slate-900">
                      {step.conversionRate.toFixed(1)}%
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
        
        {/* Top Hesitation Points */}
        <Card>
          <CardHeader>
            <CardTitle>Top Hesitation Points</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {hesitationPoints
                .sort((a, b) => b.count - a.count)
                .map((point) => (
                  <div key={point.event} className="flex items-center justify-between p-3 bg-red-50 rounded-lg border border-red-200">
                    <div>
                      <p className="font-medium text-red-900 capitalize">
                        {point.event.replace(/_/g, ' ')}
                      </p>
                      <p className="text-sm text-red-700">
                        {point.percentage}% of landing visitors
                      </p>
                    </div>
                    <div className="text-2xl font-bold text-red-900">
                      {point.count}
                    </div>
                  </div>
                ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
