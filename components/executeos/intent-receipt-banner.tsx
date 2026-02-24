'use client'

/**
 * "I understood this as:" banner — always visible during PLANNING, APPROVAL_REQUIRED, EXECUTING, NEEDS_YOU, CLARIFY_INTENT.
 * Shows parsedGoal, domain, mode, confidence. "Not right?" triggers onNotRight (e.g. focus input, clear approval).
 */

export interface IntentReceiptData {
  intentText: string
  parsedGoal?: string
  domain?: string
  executionMode?: string
  confidence?: number | { score?: number } | unknown
}

export interface IntentReceiptBannerProps {
  receipt: IntentReceiptData | null
  onNotRight?: () => void
}

export function IntentReceiptBanner({ receipt, onNotRight }: IntentReceiptBannerProps) {
  if (!receipt?.intentText) return null

  const display = receipt.parsedGoal ?? receipt.intentText
  const domain = receipt.domain ? String(receipt.domain) : undefined
  const mode = receipt.executionMode ? String(receipt.executionMode) : undefined
  const confidence =
    typeof receipt.confidence === 'number'
      ? receipt.confidence
      : (receipt.confidence as { score?: number })?.score

  return (
    <div className="px-4 py-2 border-b bg-slate-100 border-slate-200 text-sm">
      <p className="text-slate-700 font-medium">I understand. I&apos;m going to:</p>
      <p className="text-slate-800 mt-0.5">{display.length > 200 ? display.slice(0, 200) + '…' : display}</p>
      {(domain || mode || confidence != null) && (
        <p className="text-xs text-slate-500 mt-1">
          {[domain, mode, confidence != null ? `confidence ${Number(confidence)}` : null]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}
      {onNotRight && (
        <button
          type="button"
          onClick={onNotRight}
          className="mt-2 text-xs text-indigo-600 hover:text-indigo-800 underline"
        >
          Not right?
        </button>
      )}
    </div>
  )
}
