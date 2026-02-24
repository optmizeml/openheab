'use client'

/**
 * PHASE 3: Natural Referral Trigger Banner
 * 
 * Shows "Want this watching your other accounts?"
 * NOT "Invite friends"
 */

import { useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Shield, ArrowRight } from 'lucide-react'
import { shouldShowReferralTrigger, type ReferralTrigger } from '@/lib/distribution/referral-triggers'

export function ReferralTriggerBanner({ userId }: { userId: string }) {
  const [trigger, setTrigger] = useState<ReferralTrigger | null>(null)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    fetch('/api/distribution/referral-trigger')
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data?.trigger) {
          setTrigger(data.trigger)
        }
      })
      .catch(() => {})
  }, [userId])

  if (!trigger || dismissed) {
    return null
  }

  return (
    <Card className="border-blue-200 bg-blue-50/50 mb-4">
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Shield className="h-5 w-5 text-blue-600" />
            <div>
              <p className="font-medium text-blue-900">{trigger.message}</p>
              <p className="text-xs text-blue-700 mt-0.5">
                ExecutionOS can watch multiple accounts automatically
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={() => {
                // Navigate to account connection
                window.location.href = '/app/accounts'
              }}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {trigger.cta}
              <ArrowRight className="h-3 w-3 ml-1" />
            </Button>
            <button
              onClick={() => setDismissed(true)}
              className="text-blue-400 hover:text-blue-600 text-sm"
            >
              Later
            </button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
