/**
 * V11 — Why ExecutionOS (Positioning Page)
 * Reinforces differentiation without naming competitors
 */

import { Metadata } from 'next'
import Link from 'next/link'

export const dynamic = 'force-dynamic'
export const revalidate = 3600

function baseUrl(): string {
  if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`
  return 'http://localhost:3000'
}

export async function generateMetadata(): Promise<Metadata> {
  const url = `${baseUrl()}/public/why-executionos`
  
  return {
    title: 'Why OpenHeab — No babysitting. No hidden actions. Proof built in.',
    description: 'OpenHeab runs through your real systems. One step at a time. Approval when needed. Verifiable outcomes.',
    openGraph: {
      title: 'Why OpenHeab',
      description: 'No babysitting. No hidden actions. Proof built in.',
      type: 'website',
      url,
    },
  }
}

export default function WhyOpenHeabPage() {
  return (
    <main className="min-h-screen bg-[#0B0F14] text-[#F5F7FA]">
      <div className="max-w-4xl mx-auto px-4 py-16">
        <h1 className="text-4xl font-bold mb-12 text-center">
          Why OpenHeab
        </h1>
        
        <section className="mb-12">
          <h2 className="text-2xl font-semibold mb-4">No babysitting.</h2>
          <p className="text-lg text-[#E5E7EB] mb-4">
            Tell it what you want. It keeps it done. No prompts. No workflows. No checking back.
          </p>
          <p className="text-[#9CA3AF]">
            OpenHeab runs through your real systems. It maintains state. It prevents drift. It handles your work.
          </p>
        </section>

        <section className="mb-12">
          <h2 className="text-2xl font-semibold mb-4">No hidden actions.</h2>
          <p className="text-lg text-[#E5E7EB] mb-4">
            Every step is visible. Every outcome is verified. Every change is shareable proof.
          </p>
          <p className="text-[#9CA3AF]">
            One step at a time. Approval when needed. Clear boundaries. You grant authority once. It maintains automatically within scope.
          </p>
        </section>

        <section className="mb-12">
          <h2 className="text-2xl font-semibold mb-4">Proof built in.</h2>
          <p className="text-lg text-[#E5E7EB] mb-4">
            Every execution generates verifiable proof. Share links. Embed badges. No trust required.
          </p>
          <p className="text-[#9CA3AF]">
            Every action follows a verified plan. No surprises. Outcomes are reproducible. Shareable references for every meaningful action.
          </p>
        </section>

        <div className="text-center mt-16">
          <Link
            href="/public/landing"
            className="inline-block px-6 py-3 bg-[#4A90E2] text-white font-medium rounded-xl hover:bg-[#3B7BC7] transition-colors min-h-[44px] flex items-center justify-center"
          >
            Get started
          </Link>
        </div>
      </div>
    </main>
  )
}
