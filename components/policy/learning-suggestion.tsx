/**
 * POLICY BRAIN - Learning Suggestion UI
 * 
 * PHASE 3: Suggests policy updates after repeated approvals
 */

'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { X, Check } from 'lucide-react'

interface LearningSuggestion {
  category: string
  suggestion: { actionRule: 'auto' | 'never' }
}

export function LearningSuggestion({ userId }: { userId: string }) {
  const [suggestion, setSuggestion] = useState<LearningSuggestion | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    checkSuggestions()
  }, [userId])

  async function checkSuggestions() {
    try {
      // Check all categories for suggestions
      const categories = ['subscriptions', 'refunds', 'invoices', 'payments', 'accounts', 'communication']
      
      for (const category of categories) {
        const res = await fetch(`/api/policy/learning-suggestion?category=${category}`)
        if (res.ok) {
          const data = await res.json()
          if (data.shouldSuggest) {
            setSuggestion({
              category,
              suggestion: data.suggestion,
            })
            break
          }
        }
      }
    } catch (error) {
      console.error('Failed to check suggestions:', error)
    } finally {
      setLoading(false)
    }
  }

  async function acceptSuggestion() {
    if (!suggestion) return

    try {
      const res = await fetch('/api/policy/accept-suggestion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: suggestion.category,
          actionRule: suggestion.suggestion.actionRule,
        }),
      })

      if (res.ok) {
        setSuggestion(null)
        // Reload policies
        window.location.reload()
      }
    } catch (error) {
      console.error('Failed to accept suggestion:', error)
    }
  }

  async function dismissSuggestion() {
    if (!suggestion) return

    try {
      const res = await fetch('/api/policy/dismiss-suggestion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: suggestion.category,
        }),
      })

      if (res.ok) {
        setSuggestion(null)
      }
    } catch (error) {
      console.error('Failed to dismiss suggestion:', error)
    }
  }

  if (loading || !suggestion) {
    return null
  }

  const categoryLabels: Record<string, string> = {
    subscriptions: 'subscriptions',
    refunds: 'refunds',
    invoices: 'invoices',
    payments: 'payments',
    accounts: 'account changes',
    communication: 'communication',
  }

  const suggestionText =
    suggestion.suggestion.actionRule === 'auto'
      ? `You've approved ${categoryLabels[suggestion.category]} 3 times. Always handle these automatically?`
      : `You've consistently denied ${categoryLabels[suggestion.category]}. Never handle these?`

  return (
    <Card className="border-blue-200 bg-blue-50/50">
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <p className="font-medium text-slate-900 mb-1">Policy Suggestion</p>
            <p className="text-sm text-slate-600">{suggestionText}</p>
          </div>
          <div className="flex gap-2 ml-4">
            <Button
              size="sm"
              variant="outline"
              onClick={dismissSuggestion}
            >
              <X className="h-3 w-3 mr-1" />
              No
            </Button>
            <Button
              size="sm"
              onClick={acceptSuggestion}
            >
              <Check className="h-3 w-3 mr-1" />
              Yes
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
