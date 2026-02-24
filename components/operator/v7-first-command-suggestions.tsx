/**
 * V7 — First Command Booster
 * Show suggestion buttons for new users
 */

'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'

const SUGGESTIONS = [
  { id: 'fix_billing', text: 'Fix billing alignment', command: 'Fix billing alignment issues' },
  { id: 'clean_inbox', text: 'Clean up inbox', command: 'Clean up my inbox' },
  { id: 'close_tickets', text: 'Close stale tickets', command: 'Close stale tickets' },
  { id: 'fix_tests', text: 'Fix failing tests', command: 'Fix failing tests' },
]

interface FirstCommandSuggestionsProps {
  onSuggestionClick: (command: string) => void
}

export function FirstCommandSuggestions({ onSuggestionClick }: FirstCommandSuggestionsProps) {
  const [clicked, setClicked] = useState<string | null>(null)

  const handleClick = (suggestion: typeof SUGGESTIONS[0]) => {
    setClicked(suggestion.id)
    onSuggestionClick(suggestion.command)
    
    // Track metric
    fetch('/api/metrics/suggestion-clicked', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ suggestion_id: suggestion.id }),
    }).catch(() => {})
  }

  return (
    <div className="mb-4 space-y-2">
      <p className="text-sm text-slate-600 mb-2">Try:</p>
      <div className="flex flex-wrap gap-2">
        {SUGGESTIONS.map((suggestion) => (
          <Button
            key={suggestion.id}
            variant="outline"
            size="sm"
            onClick={() => handleClick(suggestion)}
            disabled={clicked === suggestion.id}
            className="text-xs"
          >
            {suggestion.text}
          </Button>
        ))}
      </div>
    </div>
  )
}
