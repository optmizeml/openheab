'use client'

import { useState, useEffect, useRef } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Copy, CheckCircle2, Users, Gift } from 'lucide-react'
// Referral functions are called via API routes

interface Referral {
  id: string
  referralCode: string
  status: 'pending' | 'completed' | 'expired'
  reward?: {
    type: 'credits' | 'feature' | 'discount'
    amount?: number
    description: string
  }
  createdAt: string
  completedAt?: string
}

interface ReferralDashboardProps {
  userId: string
}

export function ReferralDashboard({ userId }: ReferralDashboardProps) {
  const [referralCode, setReferralCode] = useState<string>('')
  const [referrals, setReferrals] = useState<Referral[]>([])
  const [copied, setCopied] = useState(false)
  const [loading, setLoading] = useState(true)
  const didFireReferralGenerated = useRef(false)

  useEffect(() => {
    loadReferralData()
  }, [userId])

  const loadReferralData = async () => {
    try {
      // Get referral code via API
      const codeResponse = await fetch('/api/referrals/code')
      if (codeResponse.ok) {
        const codeData = await codeResponse.json()
        setReferralCode(codeData.referralCode)
        if (!didFireReferralGenerated.current && (codeData.referralCode || codeData.referralLink)) {
          didFireReferralGenerated.current = true
          fetch('/api/metrics/onboarding-event', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ eventType: 'referral_link_generated' }),
          }).catch(() => {})
        }
      }

      // Get user referrals via API
      const referralsResponse = await fetch('/api/referrals/list')
      if (referralsResponse.ok) {
        const referralsData = await referralsResponse.json()
        setReferrals(referralsData.referrals || [])
      }
    } catch (error) {
      console.error('Failed to load referral data:', error)
    } finally {
      setLoading(false)
    }
  }

  const copyReferralLink = async () => {
    try {
      const response = await fetch('/api/referrals/code')
      if (response.ok) {
        const data = await response.json()
        await navigator.clipboard.writeText(data.referralLink)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      }
    } catch (error) {
      console.error('Failed to copy referral link:', error)
    }
  }

  const completedCount = referrals.filter(r => r.status === 'completed').length
  const pendingCount = referrals.filter(r => r.status === 'pending').length

  if (loading) {
    return <div className="text-slate-600">Loading...</div>
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Gift className="h-5 w-5" />
            Referral Program
          </CardTitle>
          <CardDescription>
            Share OpenHeab with friends. Both of you get 1 month Pro free.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="text-sm font-medium text-slate-700 mb-2 block">
              Your referral code
            </label>
            <div className="flex gap-2">
              <div className="flex-1 px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono text-lg">
                {referralCode}
              </div>
              <Button
                onClick={copyReferralLink}
                variant="outline"
                size="lg"
              >
                {copied ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 mr-2" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 mr-2" />
                    Copy link
                  </>
                )}
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-slate-50 rounded-lg p-4">
              <div className="flex items-center gap-2 mb-1">
                <Users className="h-4 w-4 text-slate-600" />
                <span className="text-sm text-slate-600">Completed</span>
              </div>
              <div className="text-2xl font-bold text-slate-900">{completedCount}</div>
            </div>
            <div className="bg-slate-50 rounded-lg p-4">
              <div className="flex items-center gap-2 mb-1">
                <Users className="h-4 w-4 text-slate-600" />
                <span className="text-sm text-slate-600">Pending</span>
              </div>
              <div className="text-2xl font-bold text-slate-900">{pendingCount}</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {referrals.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Your Referrals</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {referrals.map((referral) => (
                <div
                  key={referral.id}
                  className="flex items-center justify-between p-3 bg-slate-50 rounded-lg"
                >
                  <div>
                    <div className="font-mono text-sm text-slate-900">
                      {referral.referralCode}
                    </div>
                    <div className="text-xs text-slate-600">
                      {new Date(referral.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <Badge
                    variant={
                      referral.status === 'completed'
                        ? 'default'
                        : referral.status === 'pending'
                        ? 'secondary'
                        : 'outline'
                    }
                  >
                    {referral.status}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
