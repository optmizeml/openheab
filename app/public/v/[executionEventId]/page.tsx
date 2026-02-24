/**
 * V12.3 + V13 — Public Proof. Share bar, tracking. No org_id, no internal ids, no plan steps.
 */

import { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { createServiceClient } from '@/lib/supabase/service'
import { ProofShareBar } from '@/components/v13/proof-share-bar'
import { TrustStrip } from '@/components/brand/TrustStrip'

export const dynamic = 'force-dynamic'
export const revalidate = 60 // Cache 60s

const EXECUTION_EVENT_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/

function sanitizeExecutionEventId(id: string): string | null {
  if (!id || typeof id !== 'string') return null
  const trimmed = id.trim()
  if (!EXECUTION_EVENT_ID_REGEX.test(trimmed)) return null
  return trimmed
}

function baseUrl(): string {
  if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`
  return 'http://localhost:3000'
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ executionEventId: string }>
}): Promise<Metadata> {
  const { executionEventId } = await params
  const safeId = sanitizeExecutionEventId(executionEventId)
  if (!safeId) {
    return { title: 'Execution Proof Not Found', description: 'The requested execution proof could not be found.' }
  }
  const service = createServiceClient()

  const { data: event } = await service
    .from('execution_events')
    .select('execution_event_id, event_type, created_at')
    .eq('execution_event_id', safeId)
    .maybeSingle()

  if (!event) {
    return {
      title: 'Execution Proof Not Found',
      description: 'The requested execution proof could not be found.',
    }
  }

  const url = `${baseUrl()}/public/v/${safeId}`
  const title = `Execution Proof - ${safeId.slice(0, 8)}`
  const description = `Verified execution proof for ${(event as { event_type: string }).event_type}`

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
      url,
      images: [
        {
          url: `${baseUrl()}/og/proof.png`,
          width: 1200,
          height: 630,
          alt: 'Execution Proof',
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [`${baseUrl()}/og/proof.png`],
    },
  }
}

export default async function PublicVerificationPage({
  params,
}: {
  params: Promise<{ executionEventId: string }>
}) {
  const { executionEventId } = await params
  const safeId = sanitizeExecutionEventId(executionEventId)
  if (!safeId) notFound()

  const service = createServiceClient()

  // V12.3: Select only public-safe fields. Never org_id, internal IDs, execution metadata.
  const { data: event } = await service
    .from('execution_events')
    .select('execution_event_id, event_type, event_timestamp, event_hash, finality_level')
    .eq('execution_event_id', safeId)
    .maybeSingle()

  if (!event) notFound()

  const evt = event as {
    execution_event_id: string
    event_type: string
    event_timestamp: string
    event_hash: string
    finality_level: string
  }

  return (
    <main className="min-h-screen bg-[#0B0F14]">
      <TrustStrip variant="dark" />
      <div className="max-w-4xl mx-auto px-4 py-16">
        <div className="text-center mb-8">
          <p className="text-sm text-[#00C26F] font-medium mb-2">OpenHeab verified this outcome.</p>
          <h1 className="text-3xl font-bold text-[#F5F7FA] mb-4">Execution Proof</h1>
          <p className="text-[#9CA3AF]">Verified execution reference. No org_id or internal data.</p>
        </div>

        <div className="bg-[#1A222C] rounded-xl border border-[#1A222C] p-6 mb-6">
          <div className="space-y-4">
            <div>
              <span className="text-sm font-medium text-[#9CA3AF]">Reference:</span>
              <code className="block mt-1 text-sm text-[#F5F7FA] font-mono break-all">
                openheab://ref/{evt.execution_event_id}
              </code>
            </div>
            <div>
              <span className="text-sm font-medium text-[#9CA3AF]">Event Type:</span>
              <p className="text-sm text-[#F5F7FA] mt-1">{evt.event_type}</p>
            </div>
            <div>
              <span className="text-sm font-medium text-[#9CA3AF]">Status:</span>
              <p className="text-sm text-[#F5F7FA] mt-1">
                {evt.finality_level === 'irreversible' ? 'Verified' : evt.finality_level === 'firm' ? 'Stable' : 'Drift detected'}
              </p>
            </div>
            <div>
              <span className="text-sm font-medium text-[#9CA3AF]">Hash:</span>
              <code className="block mt-1 text-xs text-[#9CA3AF] font-mono break-all">
                {evt.event_hash}
              </code>
            </div>
            <div>
              <span className="text-sm font-medium text-[#9CA3AF]">Timestamp:</span>
              <p className="text-sm text-[#F5F7FA] mt-1">
                {new Date(evt.event_timestamp).toLocaleString()}
              </p>
            </div>
          </div>
        </div>

        <ProofShareBar executionEventId={safeId} />

        <div className="text-center mt-4">
          <p className="text-sm text-[#9CA3AF]">
            This proof is verifiable and shareable. No personal information is included.
          </p>
        </div>
      </div>
    </main>
  )
}
