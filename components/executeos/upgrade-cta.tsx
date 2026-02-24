/**
 * Upgrade CTA Component
 * 
 * PHASE 6: Upgrade moment when hitting caps or high-value execution
 */

'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Zap, ArrowRight, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'

interface UpgradeCTAProps {
  currentPlan: 'FREE' | 'PRO' | 'ELITE'
  capExceeded?: {
    type: 'email' | 'exec' | 'credits'
    current: number
    limit: number
  }
  creditsRemaining?: number
  onDismiss?: () => void
  goalId?: string
}

export function UpgradeCTA({
  currentPlan,
  capExceeded,
  creditsRemaining,
  onDismiss,
  goalId,
}: UpgradeCTAProps) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  const handleUpgrade = async (targetPlan: 'PRO' | 'ELITE') => {
    setLoading(true)
    try {
      const response = await fetch('/api/stripe/create-checkout-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planTier: targetPlan }),
      })

      if (response.ok) {
        const { url } = await response.json()
        window.location.href = url
      } else {
        const error = await response.json()
        alert(`Failed to start checkout: ${error.message || 'Please try again'}`)
      }
    } catch (error) {
      console.error('Failed to upgrade:', error)
      alert('Failed to start checkout. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const targetPlan = currentPlan === 'FREE' ? 'PRO' : 'ELITE'
  const targetPlanName = currentPlan === 'FREE' ? 'Pro' : 'Elite'

  return (
    <Card className="p-6 border-2 border-indigo-200 bg-gradient-to-br from-indigo-50 to-purple-50 relative">
      {onDismiss && (
        <button
          onClick={onDismiss}
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-600"
        >
          <X className="h-4 w-4" />
        </button>
      )}

      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <div className="p-2 bg-indigo-100 rounded-lg">
            <Zap className="h-5 w-5 text-indigo-600" />
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-bold text-slate-900 mb-1">
              {capExceeded ? 'Cap Reached' : creditsRemaining !== undefined && creditsRemaining < 20 ? 'Credits Running Low' : 'Upgrade to Continue'}
            </h3>
            {capExceeded && (
              <p className="text-sm text-slate-600 mb-2">
                You've used {capExceeded.current} of {capExceeded.limit} {capExceeded.type === 'email' ? 'emails' : 'executions'} today.
              </p>
            )}
            {creditsRemaining !== undefined && creditsRemaining < 20 && (
              <p className="text-sm text-slate-600 mb-2">
                You have {creditsRemaining} credits remaining this month.
              </p>
            )}
            <p className="text-sm text-slate-700">
              Upgrade to <strong>{targetPlanName}</strong> to get more {capExceeded?.type === 'email' ? 'emails' : capExceeded?.type === 'exec' ? 'executions' : 'credits'} and continue your task.
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <Button
            onClick={() => handleUpgrade(targetPlan)}
            disabled={loading}
            className="flex-1 bg-indigo-600 hover:bg-indigo-700"
          >
            {loading ? 'Loading...' : `Upgrade to ${targetPlanName}`}
            <ArrowRight className="h-4 w-4 ml-2" />
          </Button>
          <Button
            onClick={() => router.push('/pricing')}
            variant="outline"
            className="flex-1"
          >
            View Plans
          </Button>
        </div>

        {goalId && (
          <p className="text-xs text-slate-500 text-center">
            Your task will automatically resume after upgrade
          </p>
        )}
      </div>
    </Card>
  )
}
