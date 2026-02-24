/**
 * V11 — Pricing Section (Free + Pro only)
 */

'use client'

import Link from 'next/link'
import { trackLandingEvent } from '@/lib/analytics/growth'

export function LandingPricing() {
  const handleGoPro = () => {
    trackLandingEvent('landing_go_pro_clicked')
  }

  const handleTryFree = () => {
    trackLandingEvent('landing_try_free_clicked')
  }

  return (
    <section className="py-16">
      <div className="max-w-4xl mx-auto px-4">
        <h2 className="text-3xl font-bold text-slate-900 mb-12 text-center">
          Simple pricing
        </h2>
        <div className="grid md:grid-cols-2 gap-6 max-w-3xl mx-auto">
          {/* Free */}
          <div className="bg-white rounded-lg border border-slate-200 p-8">
            <h3 className="text-2xl font-bold text-slate-900 mb-2">Free</h3>
            <p className="text-slate-600 mb-6">Get started</p>
            <ul className="space-y-3 mb-8 text-sm text-slate-700">
              <li>• 1 active goal</li>
              <li>• 3 ongoing processes</li>
              <li>• Browser limited</li>
              <li>• Verification always free</li>
            </ul>
            <Link
              href="/app/operator"
              onClick={handleTryFree}
              className="block w-full px-6 py-3 bg-slate-900 text-white font-medium rounded-lg hover:bg-slate-800 transition-colors text-center"
            >
              Try it free
            </Link>
          </div>

          {/* Pro */}
          <div className="bg-slate-900 rounded-lg border border-slate-900 p-8 text-white">
            <h3 className="text-2xl font-bold mb-2">Pro</h3>
            <p className="text-slate-300 mb-6">Unlimited automation</p>
            <ul className="space-y-3 mb-8 text-sm text-slate-200">
              <li>• Unlimited processes</li>
              <li>• Authority compression</li>
              <li>• Runtime support</li>
              <li>• Everything in Free</li>
            </ul>
            <Link
              href="/app/settings/billing"
              onClick={handleGoPro}
              className="block w-full px-6 py-3 bg-white text-slate-900 font-medium rounded-lg hover:bg-slate-100 transition-colors text-center"
            >
              Go Pro
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}
