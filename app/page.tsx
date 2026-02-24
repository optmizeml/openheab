/**
 * PART 2: Home Experience - Live Status Dashboard
 * 
 * The homepage becomes a live status dashboard showing:
 * 1) Protected right now - Active guards currently watching accounts
 * 2) Recently handled - Latest completed actions
 * 3) Potential issues - Detected but not yet handled items
 * 4) Value saved - Total money and time protected
 */

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Shield, CheckCircle2, AlertTriangle, DollarSign, Clock, Eye } from 'lucide-react'
import { calculateValueLedger } from '@/lib/executeos/value-ledger'
import { translate } from '@/lib/product/language'
import { RiskSignalsPanel } from '@/components/risk/risk-signals-panel'
import { ExposureScoreBadge } from '@/components/risk/exposure-score-badge'
import { TimeSensitiveBanner } from '@/components/risk/time-sensitive-banner'
import { WatchFeedbackBanner } from '@/components/risk/watch-feedback-banner'
import { CoverageHealth } from '@/components/coverage/coverage-health'
import { ObligationsList } from '@/components/ownership/obligations-list'
import { transformStatusMessage } from '@/lib/ownership/language-transformer'

export default async function HomePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  if (!user) {
    redirect('/landing')
  }
  
  // Get active guards (responsibilities)
  const { data: activeGuards } = await supabase
    .from('responsibilities')
    .select('id, outcome, domain, state, updated_at')
    .eq('user_id', user.id)
    .in('state', ['stable', 'scaling', 'under_converting'])
    .order('updated_at', { ascending: false })
    .limit(10)
  
  // Get recently handled (completed runs)
  const { data: recentHandled } = await supabase
    .from('execution_runs')
    .select(`
      id,
      status,
      started_at,
      ended_at,
      metadata,
      goals!inner(intent_text, organization_id)
    `)
    .eq('user_id', user.id)
    .eq('status', 'completed')
    .order('ended_at', { ascending: false })
    .limit(10)
  
  // Get potential issues (needs_you runs)
  const { data: potentialIssues } = await supabase
    .from('execution_runs')
    .select(`
      id,
      status,
      started_at,
      metadata,
      goals!inner(intent_text)
    `)
    .eq('user_id', user.id)
    .eq('status', 'needs_you')
    .order('started_at', { ascending: false })
    .limit(5)
  
  // Get value saved
  const valueData = await calculateValueLedger(user.id)
  
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h1 className="text-4xl font-bold text-slate-900 mb-2">
                Your protection dashboard
              </h1>
              <p className="text-lg text-slate-600">
                OpenHeab is watching your accounts and handling issues automatically
              </p>
            </div>
            {/* PHASE 2: Exposure Score */}
            <ExposureScoreBadge userId={user.id} />
          </div>
          
          {/* PHASE 6: Watch Feedback */}
          <WatchFeedbackBanner userId={user.id} />
          
          {/* PHASE 4: Time Sensitivity */}
          <TimeSensitiveBanner userId={user.id} />
          
          {/* PHASE 1: Risk Signals */}
          <RiskSignalsPanel userId={user.id} />
        </div>

        {/* Value Saved Banner */}
        <Card className="mb-6 border-0 shadow-lg bg-gradient-to-r from-emerald-50 to-blue-50">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-600 mb-1">This month we prevented</p>
                <p className="text-3xl font-bold text-emerald-900">
                  ${valueData.last30Days.moneySaved.toFixed(0)} in charges
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm text-slate-600 mb-1">Total protected</p>
                <p className="text-2xl font-bold text-blue-900">
                  ${valueData.lifetime.moneySaved.toFixed(0)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* PHASE 5: Coverage Health */}
        <div className="mb-6">
          <CoverageHealth userId={user.id} />
        </div>

        {/* PHASE 2: Obligations - Things you no longer need to remember */}
        <div className="mb-6">
          <ObligationsList userId={user.id} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Protected Right Now */}
          <Card className="border-0 shadow-lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Eye className="h-5 w-5 text-blue-600" />
                {transformStatusMessage('Protected Right Now')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {!activeGuards || activeGuards.length === 0 ? (
                <div className="text-center py-8">
                  <Shield className="h-12 w-12 text-slate-300 mx-auto mb-3" />
                  <p className="text-slate-600 mb-2">No active guards yet</p>
                  <p className="text-sm text-slate-500">Set up your first guard to start protecting your accounts</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {activeGuards.map((guard) => (
                    <div key={guard.id} className="flex items-center justify-between p-3 bg-blue-50 rounded-lg">
                      <div className="flex-1">
                        <p className="font-medium text-slate-900">{translate(guard.outcome)}</p>
                        <p className="text-xs text-slate-600 mt-1">
                          Last checked {new Date(guard.updated_at).toLocaleString()}
                        </p>
                      </div>
                      <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">
                        Active
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Recently Handled */}
          <Card className="border-0 shadow-lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                {transformStatusMessage('Recently Handled')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {!recentHandled || recentHandled.length === 0 ? (
                <div className="text-center py-8">
                  <CheckCircle2 className="h-12 w-12 text-slate-300 mx-auto mb-3" />
                  <p className="text-slate-600">No actions handled yet</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {recentHandled.map((run: any) => {
                    const goal = run.goals
                    const metadata = (run.metadata || {}) as Record<string, unknown>
                    return (
                      <div key={run.id} className="p-3 bg-emerald-50 rounded-lg">
                        <p className="font-medium text-slate-900">
                          {translate(goal?.intent_text || 'Action completed')}
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          <Badge variant="outline" className="bg-white text-emerald-700 border-emerald-200 text-xs">
                            {metadata.terminal === 'COMPLETE_WITH_PROOF' ? 'Confirmed' : 'Handled'}
                          </Badge>
                          <span className="text-xs text-slate-600">
                            {run.ended_at ? new Date(run.ended_at).toLocaleString() : 'Recently'}
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Potential Issues */}
          {potentialIssues && potentialIssues.length > 0 && (
            <Card className="border-0 shadow-lg border-amber-200 bg-amber-50/50">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-amber-900">
                  <AlertTriangle className="h-5 w-5" />
                  {transformStatusMessage('Potential Issues')}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {potentialIssues.map((run: any) => {
                    const goal = run.goals
                    return (
                      <div key={run.id} className="p-3 bg-white rounded-lg border border-amber-200">
                        <p className="font-medium text-slate-900">
                          {translate(goal?.intent_text || 'Action needs attention')}
                        </p>
                        <p className="text-xs text-amber-700 mt-1">
                          Needs your attention to continue
                        </p>
                      </div>
                    )
                  })}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
