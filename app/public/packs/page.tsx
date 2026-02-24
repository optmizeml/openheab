/**
 * V13.7 — Public packs directory. EVIDENCE_INFRA. Mobile-first.
 */

import { Metadata } from 'next'
import { PacksDirectoryClient } from './packs-directory-client'
import { TrustStrip } from '@/components/brand/TrustStrip'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const
export const revalidate = 60

function baseUrl(): string {
  if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`
  return 'http://localhost:3000'
}

export async function generateMetadata(): Promise<Metadata> {
  const url = `${baseUrl()}/public/packs`
  return {
    title: 'Starter packs',
    description: 'One-tap routine bundles for common work.',
    openGraph: {
      title: 'Starter packs',
      description: 'One-tap routine bundles for common work.',
      type: 'website',
      url,
    },
  }
}

export default function PacksDirectoryPage() {
  return (
    <main className="min-h-screen bg-[#0B0F14] text-[#F5F7FA]">
      <TrustStrip variant="dark" />
      <div className="p-4 max-w-lg mx-auto">
      <h1 className="text-xl font-medium mb-4">Starter packs</h1>
      <PacksDirectoryClient />
      </div>
    </main>
  )
}
