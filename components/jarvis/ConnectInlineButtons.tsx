'use client'

/**
 * Connect flow: Billing / Email / Support / Dev. On tap set v13_1_pending_command and redirect to cta_url.
 * No auto-redirect. Min 44px touch targets.
 */

const LABELS: Record<string, string> = {
  billing: 'Billing',
  email: 'Email',
  support: 'Support',
  dev: 'Dev',
}

const SYSTEMS = ['billing', 'email', 'support', 'dev'] as const

interface ConnectInlineButtonsProps {
  ctaUrl: string
  pendingCommand?: string
}

export function ConnectInlineButtons({ ctaUrl, pendingCommand }: ConnectInlineButtonsProps) {
  const handleTap = (system: string) => {
    if (typeof window !== 'undefined' && pendingCommand) {
      sessionStorage.setItem('v13_1_pending_command', pendingCommand)
    }
    window.location.href = ctaUrl
  }

  return (
    <div className="mb-4">
      <p className="text-sm text-slate-700 mb-2">Connect a system to continue.</p>
      <div className="flex flex-wrap gap-2">
        {SYSTEMS.map((sys) => (
          <button
            key={sys}
            type="button"
            onClick={() => handleTap(sys)}
            className="min-h-[44px] min-w-[44px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 touch-manipulation"
          >
            {LABELS[sys] ?? sys}
          </button>
        ))}
      </div>
    </div>
  )
}
