/**
 * V13.6 — Public template directory. EVIDENCE_INFRA. Mobile-first. Max 6 blocks.
 */

import { Metadata } from 'next'
import Link from 'next/link'
import { TemplatesDirectoryClient } from './templates-directory-client'
import { TrustStrip } from '@/components/brand/TrustStrip'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const
export const revalidate = 60

function baseUrl(): string {
  if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`
  return 'http://localhost:3000'
}

export async function generateMetadata(): Promise<Metadata> {
  const url = `${baseUrl()}/public/templates`
  return {
    title: 'Routines you can install',
    description: 'One-tap setups for common work.',
    openGraph: {
      title: 'Routines you can install',
      description: 'One-tap setups for common work.',
      type: 'website',
      url,
      images: [{ url: `${baseUrl()}/og/templates.png`, width: 1200, height: 630, alt: 'Routines you can install' }],
    },
  }
}

export default function TemplatesDirectoryPage() {
  return (
    <main className="min-h-screen bg-[#0B0F14] text-[#F5F7FA]">
      <TrustStrip variant="dark" />
      <div className="p-4 max-w-lg mx-auto">
      <h1 className="text-xl font-medium mb-4">Routines</h1>
      <TemplatesDirectoryClient />
      </div>
    </main>
  )
}
