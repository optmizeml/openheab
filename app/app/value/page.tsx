/**
 * PHASE 1: Value Ledger Page
 * 
 * Shows cumulative totals: Time saved, Money saved, Actions handled, Issues prevented
 * Derived from OutcomeValue and UsageEvent
 * Display lifetime + last 30 days
 */

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { calculateValueLedger } from '@/lib/executeos/value-ledger'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Clock, DollarSign, CheckCircle2, Shield, Info } from 'lucide-react'

export default async function ValuePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  if (!user) {
    redirect('/auth/login')
  }
  
  const valueData = await calculateValueLedger(user.id)
  
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-900 mb-2">Value Ledger</h1>
          <p className="text-slate-600">Your cumulative value from ExecutionOS</p>
        </div>

        {/* Lifetime Totals */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <Card className="border-0 shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600 flex items-center gap-2">
                <Clock className="h-4 w-4" />
                Time Saved
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-slate-900 mb-1">
                {valueData.lifetime.timeSavedHours.toFixed(1)}h
              </div>
              <div className="text-xs text-slate-500">
                {valueData.last30Days.timeSavedHours.toFixed(1)}h in last 30 days
              </div>
            </CardContent>
          </Card>

          <Card className="border-0 shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600 flex items-center gap-2">
                <DollarSign className="h-4 w-4" />
                Money Saved
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-emerald-600 mb-1">
                ${valueData.lifetime.moneySaved.toFixed(0)}
              </div>
              <div className="text-xs text-slate-500">
                ${valueData.last30Days.moneySaved.toFixed(0)} in last 30 days
              </div>
            </CardContent>
          </Card>

          <Card className="border-0 shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" />
                Actions Handled
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-blue-600 mb-1">
                {valueData.lifetime.actionsHandled}
              </div>
              <div className="text-xs text-slate-500">
                {valueData.last30Days.actionsHandled} in last 30 days
              </div>
            </CardContent>
          </Card>

          <Card className="border-0 shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600 flex items-center gap-2">
                <Shield className="h-4 w-4" />
                Issues Prevented
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-purple-600 mb-1">
                {valueData.lifetime.issuesPrevented}
              </div>
              <div className="text-xs text-slate-500">
                {valueData.last30Days.issuesPrevented} in last 30 days
              </div>
            </CardContent>
          </Card>
        </div>

        {/* PHASE 2: Savings Explanation */}
        {valueData.breakdown.moneySaved.length > 0 && (
          <Card className="mb-6 border-0 shadow-lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <DollarSign className="h-5 w-5" />
                Money Saved Breakdown
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {valueData.breakdown.moneySaved.map((item) => (
                <div key={item.type} className="flex items-start justify-between p-3 bg-emerald-50 rounded-lg">
                  <div className="flex-1">
                    <div className="font-semibold text-emerald-900 mb-1">
                      ${item.amount.toFixed(0)}
                    </div>
                    <div className="text-sm text-emerald-700 flex items-center gap-2">
                      <Info className="h-3 w-3" />
                      {item.explanation}
                    </div>
                  </div>
                  <Badge variant="outline" className="bg-white text-emerald-700 border-emerald-200">
                    {item.count} {item.type.replace(/_/g, ' ')}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {valueData.breakdown.timeSaved.length > 0 && (
          <Card className="mb-6 border-0 shadow-lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-5 w-5" />
                Time Saved Breakdown
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {valueData.breakdown.timeSaved.map((item) => (
                <div key={item.type} className="flex items-start justify-between p-3 bg-blue-50 rounded-lg">
                  <div className="flex-1">
                    <div className="font-semibold text-blue-900 mb-1">
                      {item.hours.toFixed(1)} hours
                    </div>
                    <div className="text-sm text-blue-700 flex items-center gap-2">
                      <Info className="h-3 w-3" />
                      {item.explanation}
                    </div>
                  </div>
                  <Badge variant="outline" className="bg-white text-blue-700 border-blue-200">
                    {item.count} {item.type.replace(/_/g, ' ')}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
