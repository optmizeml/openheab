'use client'

/**
 * Clarify response: message + max 2 questions. Calm copy. "Try again" clears state.
 */

interface ClarifyQuestion {
  question: string
  options?: string[]
}

interface ClarifyInlineProps {
  message: string
  questions?: ClarifyQuestion[]
  onTryAgain?: () => void
}

export function ClarifyInline({ message, questions = [], onTryAgain }: ClarifyInlineProps) {
  const showQuestions = questions.slice(0, 2)

  return (
    <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-4" role="region" aria-label="Clarify">
      <p className="text-sm font-medium text-slate-900 mb-2">{message}</p>
      {showQuestions.length > 0 && (
        <ul className="text-sm text-slate-700 space-y-1 mb-3" role="list">
          {showQuestions.map((q, i) => (
            <li key={i}>{q.question}</li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={() => onTryAgain?.()}
        className="min-h-[44px] min-w-[44px] rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 touch-manipulation"
      >
        Try again
      </button>
    </div>
  )
}
