/**
 * V11 — Solo-First Landing Page
 * Maximum conversion for solo users (founders, freelancers, operators)
 */

import { Metadata } from 'next'
import { LandingHero } from '@/components/public/LandingHero'
import { LandingPain } from '@/components/public/LandingPain'
import { LandingHowItWorks } from '@/components/public/LandingHowItWorks'
import { LandingExamples } from '@/components/public/LandingExamples'
import { LandingSafety } from '@/components/public/LandingSafety'
import { LandingCompounding } from '@/components/public/LandingCompounding'
import { LandingProof } from '@/components/public/LandingProof'
import { LandingSoloFirst } from '@/components/public/LandingSoloFirst'
import { LandingPricing } from '@/components/public/LandingPricing'
import { LandingFAQ } from '@/components/public/LandingFAQ'
import { LandingFinalCTA } from '@/components/public/LandingFinalCTA'
import { LandingPageViewTracker } from '@/components/public/LandingPageViewTracker'
import { LandingInstallBanner } from '@/components/public/landing-install-banner'
import { TrustStrip } from '@/components/brand/TrustStrip'

export const dynamic = 'force-dynamic'
export const revalidate = 3600

function baseUrl(): string {
  if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`
  return 'http://localhost:3000'
}

export async function generateMetadata(): Promise<Metadata> {
  const url = `${baseUrl()}/public/landing`
  
  return {
    title: 'OpenHeab — Stability, on autopilot',
    description: 'OpenHeab quietly keeps your business from breaking. Billing, inbox, support, dev checks — handled in the background.',
    openGraph: {
      title: 'OpenHeab — Stability, on autopilot',
      description: 'OpenHeab quietly keeps your business from breaking. Billing, inbox, support, dev checks — handled in the background.',
      type: 'website',
      url,
      images: [
        {
          url: `${baseUrl()}/og/landing.png`,
          width: 1200,
          height: 630,
          alt: 'OpenHeab',
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: 'OpenHeab — Stability, on autopilot',
      description: 'OpenHeab quietly keeps your business from breaking. Stability, on autopilot.',
      images: [`${baseUrl()}/og/landing.png`],
    },
  }
}

export default async function LandingPage({
  searchParams,
}: {
  searchParams: Promise<{ v?: string; install?: string }>
}) {
  const params = await searchParams
  const variant = params.v === 'b' ? 'b' : 'a'

  return (
    <main className="min-h-screen bg-[#0B0F14]">
      <LandingPageViewTracker variant={variant} />
      <LandingInstallBanner />
      
      <TrustStrip variant="dark" />

      {/* Hero */}
      <LandingHero variant={variant} />

      {/* Pain / Relatability */}
      <LandingPain />

      {/* How It Works */}
      <LandingHowItWorks />

      {/* Examples */}
      <LandingExamples />

      {/* Safety Differentiator */}
      <LandingSafety />

      {/* Compounding Magic */}
      <LandingCompounding />

      {/* Proof / Share */}
      <LandingProof />

      {/* Solo-First */}
      <LandingSoloFirst />

      {/* Pricing */}
      <LandingPricing />

      {/* FAQ */}
      <LandingFAQ />

      {/* Final CTA */}
      <LandingFinalCTA />
    </main>
  )
}
