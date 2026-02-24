'use client'

/**
 * PHASE 4: Time Sensitivity Banner
 * 
 * Show "Next charge in X days"
 * Creates urgency without pressure
 */

import { useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Clock } from 'lucide-react'

interface TimeSensitiveRisk {
  riskSignalId: string
  type: 'trial_ending' | 'recurring_charge'
  daysUntilCharge: number
  description: string
}

export function TimeSensitiveBanner({ userId }: { userId: string }) {
  const [risks, setRisks] = useState<TimeSensitiveRisk[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/risk/time-sensitive')
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data?.risks) {
          setRisks(data.risks)
        }
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [userId])

  if (loading || risks.length === 0) {
    return null
  }

  // Show the soonest risk
  const soonest = risks[0]

  return (
    <Card className="border-blue-200 bg-blue-50/50 mb-4">
      <CardContent className="p-4">
        <div className="flex items-center gap-3">
          <Clock className="h-5 w-5 text-blue-600" />
          <div className="flex-1">
            <p className="text-sm font-medium text-blue-900">
              Next charge in {soonest.daysUntilCharge} day{soonest.daysUntilCharge !== 1 ? 's' : ''}
            </p>
            <p className="text-xs text-blue-700 mt-0.5">
              {soonest.description}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
