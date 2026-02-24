'use client'

/**
 * PART 6: Persistent Value Feedback Loop
 * 
 * "This month we prevented $X in charges."
 * Daily summary: "ExecutionOS checked 14 accounts and handled 3 issues automatically."
 */

import { useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { DollarSign, Shield } from 'lucide-react'

export function ValueBanner() {
  const [valueData, setValueData] = useState<{
    monthlyMoneySaved: number
    monthlyTimeSaved: number
    dailySummary?: string
  } | null>(null)

  useEffect(() => {
    fetch('/api/value/summary')
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data) {
          setValueData(data)
        }
      })
      .catch(() => {})
  }, [])

  if (!valueData || valueData.monthlyMoneySaved === 0) {
    return null
  }

  return (
    <Card className="border-0 shadow-lg bg-gradient-to-r from-emerald-50 to-blue-50 mb-4">
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-100 rounded-lg">
              <DollarSign className="h-5 w-5 text-emerald-600" />
            </div>
            <div>
              <p className="text-sm text-slate-600 mb-0.5">This month we prevented</p>
              <p className="text-2xl font-bold text-emerald-900">
                ${valueData.monthlyMoneySaved.toFixed(0)} in charges
              </p>
            </div>
          </div>
          {valueData.dailySummary && (
            <div className="text-right">
              <p className="text-xs text-slate-600">{valueData.dailySummary}</p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
