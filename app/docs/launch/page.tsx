/**
 * V14 — Public docs: How it works (no internals)
 */

import Link from 'next/link'
import { OpenHeabLogo } from '@/components/brand/OpenHeabLogo'

export const dynamic = 'force-dynamic'

export default function DocsLaunchPage() {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <header className="max-w-3xl mx-auto px-4 pt-8">
        <OpenHeabLogo showSymbol size="md" variant="dark" />
      </header>
      <main className="max-w-2xl mx-auto px-4 py-16">
        <h1 className="text-2xl font-semibold mb-6">How it works</h1>
        <div className="space-y-6 text-sm text-slate-700">
          <p>
            OpenHeab runs stability checks in the background: billing, inbox, support, and dev. When something needs attention, you see it in one place.
          </p>
          <p>
            You connect the systems you use (email, calendar, tools). The system suggests what to do next. You approve; it runs. Nothing happens without your say-so.
          </p>
          <p>
            Packs and routines add ready-made automations. Templates and the pack directory let you install what you need with one click.
          </p>
        </div>
        <p className="mt-8">
          <Link href="/public/landing" className="text-slate-600 underline hover:text-slate-900">Back to home</Link>
        </p>
      </main>
    </div>
  )
}
