/**
 * Clarify intent panel: when plan doesn't match intent (PLAN_MISMATCH / AMBIGUOUS),
 * show 2-3 clarification options. Buttons set intent and optionally resume (no auto-submit).
 */

'use client'

import { Button } from '@/components/ui/button'
import { buildClarificationOptions } from '@/lib/executeos/task-alignment'
import type { TaskAlignmentResult } from '@/lib/executeos/task-alignment'

export interface ClarificationOptionDisplay {
  id: string
  label: string
  intentText: string
}

interface ClarifyIntentPanelProps {
  alignment: TaskAlignmentResult
  intentText: string
  onSelectIntent: (intentText: string) => void
  /** When provided (e.g. from plan_mismatch event), use these instead of buildClarificationOptions */
  options?: ClarificationOptionDisplay[]
  className?: string
}

export function ClarifyIntentPanel({
  alignment,
  intentText,
  onSelectIntent,
  options: optionsProp,
  className = '',
}: ClarifyIntentPanelProps) {
  if (alignment.aligned) return null

  const options = optionsProp ?? buildClarificationOptions(alignment, intentText).map((o) => ({ id: o.id, label: o.label, intentText: o.intentText }))
  const getLabel = (opt: { label?: string; title?: string; id: string }) => opt.label ?? opt.title ?? opt.id

  return (
    <div className={`rounded-lg border border-amber-200 bg-amber-50 p-3 ${className}`} role="region" aria-label="Clarify intent">
      <p className="text-sm font-medium text-amber-900 mb-2">{alignment.suggestion ?? 'What did you mean?'}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => (
          <Button
            key={opt.id}
            type="button"
            variant="outline"
            size="sm"
            className="text-xs"
            onClick={() => onSelectIntent(opt.intentText)}
          >
            {getLabel(opt as { label?: string; title?: string; id: string })}
          </Button>
        ))}
      </div>
    </div>
  )
}
