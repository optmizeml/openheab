/**
 * PHASE 5: Paywall Moment Page
 * 
 * User reaches this page only after:
 * - value generated > threshold OR
 * - limit reached
 * 
 * Shows: What ExecutionOS already did, What will stop, What continues after upgrade
 */

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { calculateValueLedger } from '@/lib/executeos/value-ledger'
import { checkUsageStatus } from '@/lib/executeos/usage-limits'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CheckCircle2, XCircle, ArrowRight, Shield, Clock, DollarSign } from 'lucide-react'
import { ContinueCheckout } from '@/components/executeos/continue-checkout'
import { GuardsPauseList } from '@/components/product/guards-pause-list'

export default async function ContinuePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  if (!user) {
    redirect('/auth/login')
  }
  
  const valueData = await calculateValueLedger(user.id)
  const usageStatus = await checkUsageStatus(user.id)
  
  // Get active responsibilities
  const { data: responsibilities } = await supabase
    .from('responsibilities')
    .select('id, outcome, domain')
    .eq('user_id', user.id)
    .in('state', ['stable', 'scaling', 'under_converting'])
    .limit(5)
  
  const valueThreshold = 50 // $50 minimum value to show this page
  const shouldShow = valueData.lifetime.moneySaved >= valueThreshold || usageStatus.limitReached
  
  if (!shouldShow) {
    redirect('/app')
  }
  
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-slate-900 mb-2">
            Keep Protection Active
          </h1>
          <p className="text-lg text-slate-600">
            OpenHeab has been protecting your accounts
          </p>
        </div>

        {/* What OpenHeab already did */}
        <Card className="mb-6 border-0 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              What OpenHeab already did
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="text-center p-4 bg-emerald-50 rounded-lg">
                <DollarSign className="h-6 w-6 text-emerald-600 mx-auto mb-2" />
                <div className="text-2xl font-bold text-emerald-900">
                  ${valueData.lifetime.moneySaved.toFixed(0)}
                </div>
                <div className="text-xs text-emerald-700">Saved</div>
              </div>
              <div className="text-center p-4 bg-blue-50 rounded-lg">
                <Clock className="h-6 w-6 text-blue-600 mx-auto mb-2" />
                <div className="text-2xl font-bold text-blue-900">
                  {valueData.lifetime.timeSavedHours.toFixed(0)}h
                </div>
                <div className="text-xs text-blue-700">Saved</div>
              </div>
              <div className="text-center p-4 bg-purple-50 rounded-lg">
                <Shield className="h-6 w-6 text-purple-600 mx-auto mb-2" />
                <div className="text-2xl font-bold text-purple-900">
                  {valueData.lifetime.actionsHandled}
                </div>
                <div className="text-xs text-purple-700">Handled</div>
              </div>
            </div>
            
            {responsibilities && responsibilities.length > 0 && (
              <div className="pt-4 border-t border-slate-200">
                <p className="text-sm font-medium text-slate-700 mb-2">Active responsibilities:</p>
                <ul className="space-y-1">
                  {responsibilities.map((resp) => (
                    <li key={resp.id} className="text-sm text-slate-600 flex items-center gap-2">
                      <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                      {resp.outcome}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>

        {/* What Will Stop */}
        {usageStatus.limitReached && (
          <Card className="mb-6 border-0 shadow-lg border-red-200 bg-red-50/50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-red-900">
                <XCircle className="h-5 w-5" />
                What Will Stop
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 text-slate-700">
                <p className="font-medium">We'll stop watching some accounts soon.</p>
                <p className="text-sm">Your guards will pause unless you keep protection active.</p>
                {/* Show which guards pause first */}
                <GuardsPauseList userId={user.id} />
              </div>
            </CardContent>
          </Card>
        )}

        {/* PHASE 6: What Continues After Upgrade (Outcome-based language) */}
        <Card className="mb-6 border-0 shadow-lg border-emerald-200 bg-emerald-50/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-emerald-900">
              <ArrowRight className="h-5 w-5" />
              What Continues After Upgrade
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 mt-0.5" />
                <div>
                  <p className="font-medium text-slate-900">Keep watching your accounts</p>
                  <p className="text-sm text-slate-600">Your guards stay active</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 mt-0.5" />
                <div>
                  <p className="font-medium text-slate-900">Keep preventing charges</p>
                  <p className="text-sm text-slate-600">We'll continue stopping unwanted charges</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 mt-0.5" />
                <div>
                  <p className="font-medium text-slate-900">Keep handling issues</p>
                  <p className="text-sm text-slate-600">We'll continue handling problems automatically</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 mt-0.5" />
                <div>
                  <p className="font-medium text-slate-900">Keep all your guards active</p>
                  <p className="text-sm text-slate-600">Everything continues working as before</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* PHASE 3: Continue Flow */}
        <div className="text-center">
          <ContinueCheckout userId={user.id} planId="pro" />
        </div>
      </div>
    </div>
  )
}
