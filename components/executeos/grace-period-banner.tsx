'use client'

/**
 * PHASE 5: Grace Period Reminder Banner
 * 
 * Shows gentle reminders during grace period
 */

import { useEffect, useState } from 'react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { AlertCircle, X, Clock } from 'lucide-react'
import Link from 'next/link'

interface GracePeriodBannerProps {
  userId: string
}

export function GracePeriodBanner({ userId }: GracePeriodBannerProps) {
  const [graceInfo, setGraceInfo] = useState<{
    inGracePeriod: boolean
    hoursRemaining?: number
  } | null>(null)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    if (dismissed) return

    fetch('/api/billing/subscription-status')
      .then(res => res.json())
      .then(data => {
        if (data.inGracePeriod) {
          // Calculate hours remaining
          const hoursRemaining = data.gracePeriodEndsAt
            ? Math.max(0, Math.ceil((new Date(data.gracePeriodEndsAt).getTime() - Date.now()) / (1000 * 60 * 60)))
            : undefined
          
          setGraceInfo({
            inGracePeriod: true,
            hoursRemaining,
          })
        }
      })
      .catch(() => {})
  }, [dismissed])

  if (!graceInfo?.inGracePeriod || dismissed) {
    return null
  }

  return (
    <Card className="border-2 border-amber-300 bg-amber-50">
      <div className="p-4 flex items-start gap-3">
        <Clock className="h-5 w-5 text-amber-600 mt-0.5" />
        <div className="flex-1">
          <p className="font-medium text-amber-900 mb-1">
            Payment reminder
          </p>
          <p className="text-sm text-amber-800">
            {graceInfo.hoursRemaining !== undefined && graceInfo.hoursRemaining > 0
              ? `Your subscription payment failed. You have ${graceInfo.hoursRemaining} hour${graceInfo.hoursRemaining !== 1 ? 's' : ''} remaining before responsibilities are paused.`
              : 'Your subscription payment failed. Please update your payment method to continue.'}
          </p>
          <Link href="/app/continue">
            <Button size="sm" variant="outline" className="mt-2 border-amber-600 text-amber-700 hover:bg-amber-100">
              Update Payment
            </Button>
          </Link>
        </div>
        <button
          onClick={() => setDismissed(true)}
          className="text-amber-400 hover:text-amber-600"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </Card>
  )
}
