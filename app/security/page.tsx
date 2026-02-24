/**
 * V14 — Security: plain-language safety & privacy
 */

import { OpenHeabLogo } from '@/components/brand/OpenHeabLogo'

export const dynamic = 'force-dynamic'

export default function SecurityPage() {
  return (
    <div className="min-h-screen bg-[#0B0F14] text-[#F5F7FA]">
      <header className="max-w-3xl mx-auto px-4 pt-8">
        <OpenHeabLogo showSymbol size="md" variant="light" />
      </header>
      <main className="max-w-2xl mx-auto px-4 py-16">
        <h1 className="text-2xl font-semibold text-white mb-6">Security & privacy</h1>
        <div className="space-y-6 text-sm text-[#E5E7EB]">
          <section>
            <h2 className="font-medium text-white mb-2">How we keep things safe</h2>
            <p>
              We never store your passwords. Connectors use secure access that you approve.
              Actions run only after checks; you can pause or revoke access anytime.
            </p>
          </section>
          <section>
            <h2 className="font-medium text-white mb-2">What we store</h2>
            <p>
              We store only what’s needed to run your automations: connection status, logs of what ran (no secrets), and your preferences. No raw emails or sensitive data in our systems.
            </p>
          </section>
          <section>
            <h2 className="font-medium text-white mb-2">Your control</h2>
            <p>
              You decide what runs. Approvals, kill switches, and scopes let you limit what the system can do. Disconnect or revoke access from the app at any time.
            </p>
          </section>
        </div>
      </main>
    </div>
  )
}
