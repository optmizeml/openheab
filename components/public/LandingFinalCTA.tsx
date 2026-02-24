/**
 * V11 — Final CTA Section
 */

'use client'

import Link from 'next/link'
import { trackLandingEvent } from '@/lib/analytics/growth'

export function LandingFinalCTA() {
  const handleTryFree = () => {
    trackLandingEvent('landing_try_free_clicked')
  }

  return (
    <section className="py-16 bg-slate-900 text-white">
      <div className="max-w-4xl mx-auto px-4 text-center">
        <h2 className="text-3xl sm:text-4xl font-bold mb-6">
          Stop babysitting software.
        </h2>
        <Link
          href="/app/operator"
          onClick={handleTryFree}
          className="inline-block px-8 py-4 bg-white text-slate-900 font-medium rounded-lg hover:bg-slate-100 transition-colors"
        >
          Get started
        </Link>
      </div>
    </section>
  )
}
