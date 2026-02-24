'use client'

/**
 * PHASE 3: Guard Suggestions List
 * 
 * Convert RiskSignals → Suggested Guards
 * Single-click activation
 */

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Shield, Loader2 } from 'lucide-react'
import { trackClientEvent } from '@/lib/analytics/client'

interface RiskSignal {
  id: string
  type: string
  confidence: number
  description: string
}

export function GuardSuggestionsList({ 
  userId, 
  riskSignals 
}: { 
  userId: string
  riskSignals: RiskSignal[]
}) {
  const [activating, setActivating] = useState<string | null>(null)

  const handleActivate = async (signalId: string) => {
    setActivating(signalId)
    
    try {
      const res = await fetch('/api/risk/activate-guard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ riskSignalId: signalId }),
      })
      
      if (res.ok) {
        // Mark that guard was activated for post-action reassurance
        sessionStorage.setItem('guard_activated', 'true')
        // Reload page to show new guard
        window.location.reload()
      } else {
        alert('Failed to activate guard')
        setActivating(null)
      }
    } catch (error) {
      console.error('Failed to activate guard:', error)
      alert('Failed to activate guard')
      setActivating(null)
    }
  }

  // Convert signals to suggestions (client-side mapping)
  const suggestionMap: Record<string, { outcome: string; description: string }> = {
    'recurring_charge': {
      outcome: 'Stop unwanted recurring charges',
      description: 'Watch for recurring charges and cancel unwanted ones automatically',
    },
    'trial_ending': {
      outcome: 'Watch upcoming charges after trial periods',
      description: 'Monitor accounts for charges when trial periods end',
    },
    'duplicate_charge': {
      outcome: 'Detect and prevent duplicate charges',
      description: 'Identify duplicate charges and request refunds automatically',
    },
    'price_increase': {
      outcome: 'Watch for unexpected price increases',
      description: 'Monitor subscriptions for price changes and notify you',
    },
    'unused_subscription': {
      outcome: 'Stop charges for unused subscriptions',
      description: 'Identify and cancel subscriptions you\'re not using',
    },
  }
  
  const suggestions = riskSignals.map(signal => {
    const suggestion = suggestionMap[signal.type] || {
      outcome: 'Protect your accounts',
      description: 'Set up protection for this potential issue',
    }
    return {
      signalId: signal.id,
      riskType: signal.type,
      suggestedGuard: {
        outcome: suggestion.outcome,
        domain: 'business',
        description: suggestion.description,
      },
      confidence: signal.confidence,
    }
  })

  if (suggestions.length === 0) {
    return null
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-slate-700 mb-2">Suggested protections:</p>
      {suggestions.map((suggestion) => (
        <div key={suggestion.signalId} className="p-3 bg-white rounded-lg border border-blue-200">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1">
              <p className="text-sm font-medium text-slate-900">
                {suggestion.suggestedGuard.outcome}
              </p>
              <p className="text-xs text-slate-600 mt-1">
                {suggestion.suggestedGuard.description}
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => handleActivate(suggestion.signalId)}
              disabled={activating === suggestion.signalId}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {activating === suggestion.signalId ? (
                <>
                  <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                  Activating...
                </>
              ) : (
                <>
                  <Shield className="h-3 w-3 mr-1" />
                  Activate
                </>
              )}
            </Button>
          </div>
        </div>
      ))}
    </div>
  )
}
