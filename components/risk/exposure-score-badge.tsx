'use client'

/**
 * PHASE 2: Exposure Score Badge
 * 
 * Display "Your exposure level: Medium"
 */

import { useEffect, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { AlertTriangle, Shield, CheckCircle2 } from 'lucide-react'

type ExposureLevel = 'low' | 'medium' | 'high'

export function ExposureScoreBadge({ userId }: { userId: string }) {
  const [level, setLevel] = useState<ExposureLevel | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/risk/exposure-score')
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data?.level) {
          setLevel(data.level)
        }
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [userId])

  if (loading || !level) {
    return null
  }

  const config = {
    low: {
      label: 'Low',
      color: 'bg-emerald-100 text-emerald-700 border-emerald-200',
      icon: CheckCircle2,
    },
    medium: {
      label: 'Medium',
      color: 'bg-amber-100 text-amber-700 border-amber-200',
      icon: AlertTriangle,
    },
    high: {
      label: 'High',
      color: 'bg-red-100 text-red-700 border-red-200',
      icon: Shield,
    },
  }

  const { label, color, icon: Icon } = config[level]

  return (
    <Badge variant="outline" className={`${color} border`}>
      <Icon className="h-3 w-3 mr-1" />
      Your exposure level: {label}
    </Badge>
  )
}
