'use client'

/**
 * PHASE 6: Continuous Watch Feedback
 * 
 * Every 24h show "We checked your accounts — no new issues found"
 * Silence = anxiety, periodic reassurance = retention
 */

import { useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Eye, CheckCircle2 } from 'lucide-react'

interface WatchCheckIn {
  checkedAt: string
  issuesFound: number
  accountsChecked: number
}

export function WatchFeedbackBanner({ userId }: { userId: string }) {
  const [checkIn, setCheckIn] = useState<WatchCheckIn | null>(null)
  const [shouldShow, setShouldShow] = useState(false)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    fetch('/api/risk/watch-feedback')
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data?.shouldShow && data?.latestCheckIn) {
          setCheckIn(data.latestCheckIn)
          setShouldShow(true)
          // Auto-dismiss after 5 seconds
          setTimeout(() => setDismissed(true), 5000)
        }
      })
      .catch(() => {})
  }, [userId])

  if (!shouldShow || !checkIn || dismissed) {
    return null
  }

  const message = checkIn.issuesFound === 0
    ? `We checked your accounts — no new issues found`
    : `We checked ${checkIn.accountsChecked} account${checkIn.accountsChecked !== 1 ? 's' : ''} and found ${checkIn.issuesFound} thing${checkIn.issuesFound !== 1 ? 's' : ''} worth checking`

  return (
    <Card className="border-blue-200 bg-blue-50/50 mb-4">
      <CardContent className="p-4">
        <div className="flex items-center gap-3">
          <Eye className="h-5 w-5 text-blue-600" />
          <div className="flex-1">
            <p className="text-sm text-blue-900">
              {message}
            </p>
            <p className="text-xs text-blue-700 mt-0.5">
              Last checked {new Date(checkIn.checkedAt).toLocaleString()}
            </p>
          </div>
          <button
            onClick={() => setDismissed(true)}
            className="text-blue-400 hover:text-blue-600"
          >
            ×
          </button>
        </div>
      </CardContent>
    </Card>
  )
}
