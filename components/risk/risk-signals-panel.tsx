'use client'

/**
 * PHASE 1: Risk Signals Panel
 * 
 * Shows "We found X things worth checking"
 * PHASE 7: Privacy safety - never show merchant names, amounts, or make financial claims
 */

import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { AlertTriangle, Shield, CheckCircle2 } from 'lucide-react'
import { GuardSuggestionsList } from './guard-suggestions-list'
import { trackClientEvent } from '@/lib/analytics/client'

interface RiskSignal {
  id: string
  type: string
  confidence: number
  description: string
  detectedAt: string
}

export function RiskSignalsPanel({ userId }: { userId: string }) {
  const [signals, setSignals] = useState<RiskSignal[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/risk/signals')
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data?.signals && data.signals.length > 0) {
          setSignals(data.signals)
          trackClientEvent('risk_signals_seen', userId)
        }
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [userId])

  if (loading) {
    return null
  }

  if (signals.length === 0) {
    return null
  }

  return (
    <Card className="border-amber-200 bg-amber-50/50 mb-4">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-amber-900">
          <AlertTriangle className="h-5 w-5" />
          We found {signals.length} thing{signals.length !== 1 ? 's' : ''} worth checking
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-2 mb-4">
          {signals.map((signal) => (
            <div key={signal.id} className="p-3 bg-white rounded-lg border border-amber-200">
              <p className="text-sm text-slate-700">{signal.description}</p>
              <p className="text-xs text-slate-500 mt-1">
                Detected {new Date(signal.detectedAt).toLocaleDateString()}
              </p>
            </div>
          ))}
        </div>
        
        {/* PHASE 3: Guard Suggestions */}
        <GuardSuggestionsList userId={userId} riskSignals={signals} />
      </CardContent>
    </Card>
  )
}
