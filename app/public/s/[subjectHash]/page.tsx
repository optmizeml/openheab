/**
 * ExecutionOS — Subject snapshot. Mobile-first. EVIDENCE_INFRA.
 * Loads GET /api/public/snapshot/[subjectHash]. Bookmarkable.
 */

import { notFound } from 'next/navigation'
import { DriftPill, PolicyPill, ReliancePill } from '@/components/public/Pills'

export const dynamic = 'force-dynamic'
export const revalidate = 60

function baseUrl(): string {
  if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`
  return 'http://localhost:3000'
}

async function getSnapshot(subjectHash: string) {
  const url = `${baseUrl().replace(/\/$/, '')}/api/public/snapshot/${encodeURIComponent(subjectHash)}`
  const res = await fetch(url, {
    next: { revalidate: 60 },
    headers: { Accept: 'application/json' },
  })
  if (!res.ok) return null
  return res.json() as Promise<{
    stability_score?: number
    drift_rate_30d?: number
    reliance_level?: string
    policy?: string
    last_updated_at?: string
  }>
}

function formatTime(iso: string | undefined): string {
  if (!iso) return '—'
  try {
    const d = new Date(iso)
    const t = new Date(d.getTime())
    t.setSeconds(0, 0)
    return t.toISOString().replace('T', ' ').slice(0, 16)
  } catch {
    return iso
  }
}

export default async function SubjectSnapshotPage({
  params,
}: {
  params: Promise<{ subjectHash: string }>
}) {
  const { subjectHash } = await params
  if (!subjectHash) notFound()

  const data = await getSnapshot(subjectHash)
  if (!data) notFound()

  return (
    <main className="min-h-screen bg-white p-4 sm:p-6 max-w-lg mx-auto">
      <div className="flex flex-col gap-4">
        <h1 className="text-lg font-medium text-slate-900">Subject snapshot</h1>

        <div className="flex flex-wrap gap-2">
          <DriftPill
            status={
              data.policy === 'reconcile'
                ? 'diverged'
                : data.drift_rate_30d != null && data.drift_rate_30d > 0.1
                  ? 'lagging'
                  : 'aligned'
            }
          />
          <PolicyPill policy={data.policy ?? 'ignore'} />
          <ReliancePill level={data.reliance_level ?? 'verify'} />
        </div>

        <div className="text-sm text-slate-600">
          <span>Stability: </span>
          {data.stability_score != null ? (
            <span>{Math.round(data.stability_score * 100) / 100}</span>
          ) : (
            <span>—</span>
          )}
        </div>

        <div className="text-sm text-slate-600">
          <span>Last updated: </span>
          {formatTime(data.last_updated_at)}
        </div>

        <p className="text-xs text-slate-500">
          Subject hash (for reference): {subjectHash.slice(0, 20)}…
        </p>
      </div>
    </main>
  )
}
