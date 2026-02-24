/**
 * Account Page Content
 * Minimal account management
 */

'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { User, CreditCard, Zap, ExternalLink, CheckCircle2 } from 'lucide-react'
import Link from 'next/link'
import { ReferralDashboard } from './referral-dashboard'

interface AccountPageContentProps {
  user: any
  plan: any
  subscription: any
  usage: any
}

export function AccountPageContent({ user, plan, subscription, usage }: AccountPageContentProps) {
  const planId = (subscription?.plan_id ?? plan?.plan_tier)?.toString().toUpperCase() || 'FREE'
  const planTier = planId === 'PRO' || planId === 'ELITE' ? planId : 'FREE'
  const dailyEmailCap = plan?.daily_email_cap ?? (planTier === 'PRO' ? 100 : planTier === 'ELITE' ? 1000 : 10)
  const dailyExecCap = plan?.daily_exec_cap ?? (planTier === 'PRO' ? 50 : planTier === 'ELITE' ? 9999 : 5)
  const status = subscription?.status ?? 'active'
  const renewalDate = subscription?.current_period_end ? new Date(subscription.current_period_end).toLocaleDateString() : null

  const emailCount = usage?.email_count || 0
  const execCount = usage?.exec_count || 0

  const handleUpgrade = async (tier: 'PRO' | 'ELITE') => {
    try {
      const response = await fetch('/api/stripe/create-checkout-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planTier: tier }),
      })

      if (!response.ok) {
        throw new Error('Failed to create checkout')
      }

      const { url } = await response.json()
      window.location.href = url
    } catch (error: any) {
      alert(`Error: ${error.message}`)
    }
  }

  const handleBillingPortal = async () => {
    try {
      const response = await fetch('/api/stripe/create-portal', {
        method: 'POST',
      })

      if (!response.ok) {
        throw new Error('Failed to open billing portal')
      }

      const { url } = await response.json()
      window.location.href = url
    } catch (error: any) {
      alert(`Error: ${error.message}`)
    }
  }

  return (
    <div className="space-y-6">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-900 mb-2">Account</h1>
        <p className="text-slate-600">
          Manage your plan, billing, and connected integrations
        </p>
      </div>

      {/* Plan */}
      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Zap className="h-5 w-5" />
            Plan
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-lg font-semibold text-slate-900">{planTier}</p>
              <p className="text-sm text-slate-600">
                {dailyEmailCap} emails/day • {dailyExecCap} runs/day
                {renewalDate && status !== 'canceled' && (
                  <> • Renews {renewalDate}</>
                )}
              </p>
              {status && status !== 'active' && status !== 'trialing' && (
                <p className="text-xs text-amber-600 mt-1">Status: {status}</p>
              )}
            </div>
            <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-200">
              {planTier}
            </Badge>
          </div>

          {planTier === 'FREE' && (
            <div className="pt-4 border-t border-slate-200">
              <p className="text-sm font-medium text-slate-900 mb-3">Upgrade for more capacity:</p>
              <div className="grid sm:grid-cols-2 gap-3">
                <Button
                  onClick={() => handleUpgrade('PRO')}
                  className="bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white"
                >
                  Upgrade to PRO
                </Button>
                <Button
                  onClick={() => handleUpgrade('ELITE')}
                  variant="outline"
                  className="border-2"
                >
                  Upgrade to ELITE
                </Button>
              </div>
            </div>
          )}

          {(subscription?.stripe_subscription_id || subscription?.stripe_customer_id) && (
            <div className="pt-4 border-t border-slate-200">
              <Button
                onClick={handleBillingPortal}
                variant="outline"
                className="w-full"
              >
                <CreditCard className="mr-2 h-4 w-4" />
                Manage billing
                <ExternalLink className="ml-2 h-4 w-4" />
              </Button>
            </div>
          )}
          {!subscription && planTier !== 'FREE' && (
            <div className="pt-4 border-t border-slate-200">
              <Button onClick={handleBillingPortal} variant="outline" className="w-full">
                <CreditCard className="mr-2 h-4 w-4" />
                Manage billing
                <ExternalLink className="ml-2 h-4 w-4" />
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Usage */}
      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle>Usage Today</CardTitle>
          <CardDescription>
            Your execution activity for today
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-slate-600 mb-1">Emails</p>
              <p className="text-2xl font-bold text-slate-900">
                {emailCount} / {dailyEmailCap}
              </p>
              <div className="w-full bg-slate-100 rounded-full h-2 mt-2">
                <div
                  className="bg-indigo-600 h-2 rounded-full transition-all"
                  style={{ width: `${Math.min((emailCount / dailyEmailCap) * 100, 100)}%` }}
                />
              </div>
            </div>
            <div>
              <p className="text-sm text-slate-600 mb-1">Executions</p>
              <p className="text-2xl font-bold text-slate-900">
                {execCount} / {dailyExecCap}
              </p>
              <div className="w-full bg-slate-100 rounded-full h-2 mt-2">
                <div
                  className="bg-purple-600 h-2 rounded-full transition-all"
                  style={{ width: `${Math.min((execCount / dailyExecCap) * 100, 100)}%` }}
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Referral Program */}
      <ReferralDashboard userId={user.id} />

      {/* Connected Integrations */}
      <Card id="integrations" className="border-slate-200 scroll-mt-4">
        <CardHeader>
          <CardTitle>Connected Integrations</CardTitle>
          <CardDescription>
            Services connected to ExecuteOS
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-lg bg-blue-100 flex items-center justify-center">
                  <span className="text-blue-600 font-semibold">G</span>
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-900">Gmail</p>
                  <p className="text-xs text-slate-600">For sending emails</p>
                </div>
              </div>
              <Button
                asChild
                variant="outline"
                size="sm"
              >
                <Link href="/api/auth/google">
                  {user.email ? 'Connected' : 'Connect'}
                </Link>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
