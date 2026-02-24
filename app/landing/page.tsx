/**
 * OpenHeab — Landing
 * Stability, on autopilot.
 * Premium, minimal, high conversion.
 */

import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { OpenHeabLogo } from '@/components/brand/OpenHeabLogo'
import { TrackOnMount } from '@/components/analytics/track-on-mount'
import { CheckCircle2, Shield, FileCheck } from 'lucide-react'

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#0B0F14] text-[#F5F7FA]">
      <TrackOnMount event="landing_viewed" />

      {/* Hero */}
      <section className="max-w-3xl mx-auto px-4 sm:px-6 pt-20 pb-16 text-center">
        <OpenHeabLogo showSymbol size="lg" variant="light" className="mb-6" />
        <p className="text-lg text-[#9CA3AF] mb-4">
          Stability, on autopilot.
        </p>
        <p className="text-xl text-[#E5E7EB] mb-4 max-w-xl mx-auto">
          Billing. Inbox. Support. Dev checks.
          <br />
          Handled quietly in the background.
        </p>
        <p className="text-sm text-[#9CA3AF] mb-10 max-w-lg mx-auto">
          Get started → sign in → your dashboard shows what&apos;s protected, what was handled, and what needs you.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
          <Button
            asChild
            size="lg"
            className="bg-[#4A90E2] hover:bg-[#3B7BC7] text-white px-8 py-6 text-lg rounded-xl border-0"
          >
            <Link href="/auth/login">Get started</Link>
          </Button>
          <Button
            asChild
            variant="outline"
            size="lg"
            className="px-8 py-6 text-lg rounded-xl border-[#1A222C] text-[#F5F7FA] hover:bg-[#1A222C]"
          >
            <Link href="#how-it-works">See how it works</Link>
          </Button>
        </div>
      </section>

      {/* Problem */}
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-16 border-t border-[#1A222C]">
        <h2 className="text-2xl font-semibold text-[#F5F7FA] mb-4">
          Your business shouldn&apos;t break while you sleep.
        </h2>
        <p className="text-[#9CA3AF] mb-6">
          Small operational drift causes access issues, missed emails, stale tickets, broken workflows.
        </p>
        <p className="text-[#E5E7EB]">
          OpenHeab runs daily checks and fixes what&apos;s safe.
        </p>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="max-w-3xl mx-auto px-4 sm:px-6 py-16 border-t border-[#1A222C]">
        <h2 className="text-2xl font-semibold text-[#F5F7FA] mb-10">
          How it works
        </h2>
        <ol className="space-y-6">
          <li className="flex gap-4">
            <span className="flex-shrink-0 w-8 h-8 rounded-full bg-[#1A222C] text-[#4A90E2] flex items-center justify-center font-semibold">1</span>
            <div>
              <span className="font-medium text-[#F5F7FA]">Connect your system.</span>
            </div>
          </li>
          <li className="flex gap-4">
            <span className="flex-shrink-0 w-8 h-8 rounded-full bg-[#1A222C] text-[#4A90E2] flex items-center justify-center font-semibold">2</span>
            <div>
              <span className="font-medium text-[#F5F7FA]">Turn on a pack.</span>
            </div>
          </li>
          <li className="flex gap-4">
            <span className="flex-shrink-0 w-8 h-8 rounded-full bg-[#1A222C] text-[#4A90E2] flex items-center justify-center font-semibold">3</span>
            <div>
              <span className="font-medium text-[#F5F7FA]">OpenHeab checks daily.</span>
            </div>
          </li>
          <li className="flex gap-4">
            <span className="flex-shrink-0 w-8 h-8 rounded-full bg-[#1A222C] text-[#4A90E2] flex items-center justify-center font-semibold">4</span>
            <div>
              <span className="font-medium text-[#F5F7FA]">You approve or enable auto.</span>
            </div>
          </li>
        </ol>
        <p className="mt-8 text-[#9CA3AF]">
          No scripts. No complexity.
        </p>
      </section>

      {/* Packs */}
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-16 border-t border-[#1A222C]">
        <h2 className="text-2xl font-semibold text-[#F5F7FA] mb-6">
          Packs
        </h2>
        <ul className="grid sm:grid-cols-2 gap-4">
          {['Solo Safety Pack', 'Inbox Clean Pack', 'Support Triage Pack', 'Dev Health Pack'].map((name) => (
            <li
              key={name}
              className="rounded-xl border border-[#1A222C] bg-[#1A222C]/50 px-4 py-3 text-[#F5F7FA] font-medium"
            >
              {name}
            </li>
          ))}
        </ul>
        <p className="mt-6 text-[#9CA3AF]">
          Install. Approve. Done.
        </p>
      </section>

      {/* Trust */}
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-16 border-t border-[#1A222C]">
        <h2 className="text-2xl font-semibold text-[#F5F7FA] mb-8">
          Trust
        </h2>
        <ul className="space-y-4">
          <li className="flex items-start gap-3">
            <Shield className="h-5 w-5 text-[#00C26F] flex-shrink-0 mt-0.5" />
            <span className="text-[#E5E7EB]">Never runs without approval (unless you enable auto).</span>
          </li>
          <li className="flex items-start gap-3">
            <FileCheck className="h-5 w-5 text-[#00C26F] flex-shrink-0 mt-0.5" />
            <span className="text-[#E5E7EB]">All actions are logged.</span>
          </li>
          <li className="flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 text-[#00C26F] flex-shrink-0 mt-0.5" />
            <span className="text-[#E5E7EB]">Does not share your accounts.</span>
          </li>
        </ul>
      </section>

      {/* CTA */}
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-16 border-t border-[#1A222C]">
        <div className="text-center">
          <Button
            asChild
            size="lg"
            className="bg-[#4A90E2] hover:bg-[#3B7BC7] text-white px-8 py-6 text-lg rounded-xl"
          >
            <Link href="/auth/login">Get started</Link>
          </Button>
        </div>
      </section>

      {/* Footer */}
      <footer className="max-w-3xl mx-auto px-4 sm:px-6 py-8 border-t border-[#1A222C] text-center text-[#9CA3AF] text-sm">
        <OpenHeabLogo showSymbol size="sm" variant="light" className="mb-2" />
        <p>Stability, on autopilot.</p>
        <p className="mt-2">OpenHeab © 2026</p>
      </footer>
    </div>
  )
}
