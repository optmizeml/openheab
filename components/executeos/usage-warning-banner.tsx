'use client'

/**
 * PHASE 3: Soft Limits Warning Banner
 * 
 * Shows value-focused messaging at 70%, 90%, and 100% usage
 */

import { useEffect, useState } from 'react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { AlertTriangle, X, ArrowRight } from 'lucide-react'
import Link from 'next/link'

interface UsageWarningBannerProps {
  userId: string
}

export function UsageWarningBanner({ userId }: UsageWarningBannerProps) {
  const [usageStatus, setUsageStatus] = useState<{
    usagePercent: number
    threshold: 'normal' | 'warning' | 'critical' | 'blocked'
    message?: string
    valueGenerated?: number
  } | null>(null)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    if (dismissed) return

    fetch('/api/value/usage-status')
      .then(res => res.json())
      .then(data => {
        if (data.status && data.status.threshold !== 'normal') {
          setUsageStatus(data.status)
        }
      })
      .catch(() => {})
  }, [dismissed])

  if (!usageStatus || dismissed || usageStatus.threshold === 'normal') {
    return null
  }

  const isBlocked = usageStatus.threshold === 'blocked'
  const isCritical = usageStatus.threshold === 'critical'
  const isWarning = usageStatus.threshold === 'warning'

  return (
    <Card className={`border-2 ${
      isBlocked ? 'border-red-300 bg-red-50' :
      isCritical ? 'border-amber-300 bg-amber-50' :
      'border-blue-300 bg-blue-50'
    }`}>
      <div className="p-4 flex items-start gap-3">
        <AlertTriangle className={`h-5 w-5 mt-0.5 ${
          isBlocked ? 'text-red-600' :
          isCritical ? 'text-amber-600' :
          'text-blue-600'
        }`} />
        <div className="flex-1">
          <p className={`font-medium ${
            isBlocked ? 'text-red-900' :
            isCritical ? 'text-amber-900' :
            'text-blue-900'
          }`}>
            {usageStatus.message?.replace(/upgrade/gi, 'keep protection active') || 
             (isBlocked ? 'We\'ll stop watching some accounts soon' :
              isCritical ? 'We\'ll stop watching some accounts soon unless you keep protection active' :
              'You\'re approaching your protection limit')}
          </p>
          {isBlocked && (
            <Link href="/app/continue">
              <Button size="sm" className="mt-2 bg-red-600 hover:bg-red-700 text-white">
                Keep Protection Active
                <ArrowRight className="h-3 w-3 ml-1" />
              </Button>
            </Link>
          )}
          {isCritical && (
            <Link href="/app/continue">
              <Button size="sm" variant="outline" className="mt-2 border-amber-600 text-amber-700 hover:bg-amber-100">
                Learn More
                <ArrowRight className="h-3 w-3 ml-1" />
              </Button>
            </Link>
          )}
        </div>
        <button
          onClick={() => setDismissed(true)}
          className="text-slate-400 hover:text-slate-600"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </Card>
  )
}
