/**
 * V10 — Smart Pre-Suggestions (Contextual)
 * Shows 4 high-probability suggestions based on org state
 */

'use client'

import { useEffect, useState } from 'react'
import { getOnboardingSuggestions, trackSuggestionClicked, type OnboardingSuggestion } from '@/lib/v10/onboarding-optimizer'
import { createClient } from '@/lib/supabase/client'
import { isNewSoloUser, createImmediateConnectApproval, FIRST_IMPRESSION_SUGGESTIONS } from '@/lib/v11/first-impression-lock'

interface V10OnboardingSuggestionsProps {
  organizationId: string
  onSuggestionClick: (command: string) => void
}

export function V10OnboardingSuggestions({
  organizationId,
  onSuggestionClick,
}: V10OnboardingSuggestionsProps) {
  const [suggestions, setSuggestions] = useState<OnboardingSuggestion[]>([])
  const [clicked, setClicked] = useState<string | null>(null)

  useEffect(() => {
    const loadSuggestions = async () => {
      const supabase = createClient()
      
      // V11: Check if new solo user - use first impression lock
      const isNewSolo = await isNewSoloUser(supabase, organizationId)
      if (isNewSolo) {
        // Use static first impression suggestions
        const staticSuggestions: OnboardingSuggestion[] = FIRST_IMPRESSION_SUGGESTIONS.map((s) => ({
          text: s.text,
          category: s.provider === 'stripe' ? 'billing' : s.provider === 'gmail' ? 'inbox' : s.provider === 'zendesk' ? 'support' : 'dev',
          requires_connector: s.provider,
        }))
        setSuggestions(staticSuggestions)
      } else {
        // Use V10 smart suggestions
        const result = await getOnboardingSuggestions(supabase, organizationId)
        setSuggestions(result)
      }
    }

    if (organizationId) {
      loadSuggestions()
    }
  }, [organizationId])

  const handleClick = async (suggestion: OnboardingSuggestion) => {
    setClicked(suggestion.text)
    
    // V11: Create immediate connect approval (first impression lock)
    const supabase = createClient()
    const isNewSolo = await isNewSoloUser(supabase, organizationId)
    
    if (isNewSolo && suggestion.requires_connector) {
      // Create immediate connect approval
      const immediateAction = await createImmediateConnectApproval(supabase, organizationId, suggestion.requires_connector)
      // Redirect to connect page
      window.location.href = immediateAction.ctaUrl
      return
    }
    
    // Otherwise, prefill command bar
    onSuggestionClick(suggestion.text)
    
    // Track metric
    await trackSuggestionClicked(supabase, organizationId, suggestion)
  }

  if (suggestions.length === 0) return null

  return (
    <div className="mb-4 space-y-2">
      <p className="text-sm text-slate-600 mb-2">Try:</p>
      <div className="flex flex-wrap gap-2">
        {suggestions.map((suggestion) => (
          <button
            key={suggestion.text}
            onClick={() => handleClick(suggestion)}
            disabled={clicked === suggestion.text}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {suggestion.text}
          </button>
        ))}
      </div>
    </div>
  )
}
