/**
 * OpenHeab — Landing Hero
 */

'use client'

import Link from 'next/link'
import { trackLandingEvent } from '@/lib/analytics/growth'
import { OpenHeabLogo } from '@/components/brand/OpenHeabLogo'

interface LandingHeroProps {
  variant: 'a' | 'b'
}

export function LandingHero({ variant }: LandingHeroProps) {
  const handleTryFree = () => {
    trackLandingEvent('landing_try_free_clicked')
  }

  const handleSeeHow = () => {
    trackLandingEvent('landing_see_how_clicked')
  }

  return (
    <section className="max-w-4xl mx-auto px-4 py-16 sm:py-24">
      <div className="text-center">
        <OpenHeabLogo showSymbol size="lg" variant="light" className="mb-4" />
        <p className="text-lg text-[#9CA3AF] mb-4">
          Stability, on autopilot.
        </p>
        <p className="text-xl sm:text-2xl text-[#E5E7EB] mb-6 max-w-2xl mx-auto">
          Billing. Inbox. Support. Dev checks.
          <br />
          Handled quietly in the background.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
          <Link
            href="/auth/login"
            onClick={handleTryFree}
            className="px-6 py-3 bg-[#4A90E2] text-white font-medium rounded-xl hover:bg-[#3B7BC7] transition-colors text-center w-full sm:w-auto"
          >
            Get started
          </Link>
          <Link
            href="#how-it-works"
            onClick={handleSeeHow}
            className="px-6 py-3 bg-transparent text-[#F5F7FA] font-medium rounded-xl border border-[#1A222C] hover:bg-[#1A222C] transition-colors text-center w-full sm:w-auto"
          >
            See how it works
          </Link>
        </div>
      </div>
    </section>
  )
}
