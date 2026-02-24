'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'

const SEARCH_CHIPS = [
  { id: 'billing', label: 'Billing', q: 'billing' },
  { id: 'inbox', label: 'Inbox', q: 'inbox' },
  { id: 'support', label: 'Support', q: 'support' },
  { id: 'dev', label: 'Dev', q: 'dev' },
  { id: 'solo', label: 'Solo', q: 'solo' },
] as const

type PackItem = {
  pack_code: string
  title: string
  summary: string
  category: string
  required_system_categories: string[]
  template_codes: string[]
  install_count: number
  share_count: number
  creator_code: string | null
  installs_7d?: number
  shares_7d?: number
}

function track(eventType: string) {
  fetch('/api/metrics/onboarding-event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ eventType }),
  }).catch(() => {})
}

function PackCard({
  p,
  onInstallClick,
  installLabel = 'Install',
}: {
  p: PackItem
  onInstallClick: () => void
  installLabel?: string
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 shrink-0 w-full min-w-[280px] max-w-full">
      <h2 className="text-sm font-medium text-slate-900">{p.title}</h2>
      <p className="text-xs text-slate-600 mt-1">{p.summary}</p>
      <div className="mt-3 flex gap-2">
        <Link
          href={`/public/pack/${p.pack_code}/install`}
          onClick={onInstallClick}
          className="min-h-[44px] flex-1 flex items-center justify-center rounded-lg bg-slate-900 text-white text-sm font-medium"
        >
          {installLabel}
        </Link>
        <Link
          href={`/public/pack/${p.pack_code}`}
          className="min-h-[44px] px-4 flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 text-sm font-medium"
        >
          View
        </Link>
      </div>
    </div>
  )
}

export function PacksDirectoryClient() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [activeTab, setActiveTab] = useState<'featured' | 'trending' | 'all'>('featured')
  const [featured, setFeatured] = useState<PackItem[]>([])
  const [trending, setTrending] = useState<PackItem[]>([])
  const [allPacks, setAllPacks] = useState<PackItem[]>([])
  const [searchPacks, setSearchPacks] = useState<PackItem[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    track('pack_directory_viewed')
  }, [])

  useEffect(() => {
    let done = 0
    const check = () => {
      done++
      if (done >= 3) setLoading(false)
    }
    fetch('/api/public/packs/featured')
      .then((r) => r.json())
      .then((d) => {
        setFeatured((d.packs ?? []).slice(0, 6))
        check()
      })
      .catch(() => check())
    fetch('/api/public/packs/trending?timeframe=week')
      .then((r) => r.json())
      .then((d) => {
        setTrending((d.packs ?? []).slice(0, 6))
        check()
      })
      .catch(() => check())
    fetch('/api/public/packs?sort=popular&page=1')
      .then((r) => r.json())
      .then((d) => {
        setAllPacks(d.packs ?? [])
        check()
      })
      .catch(() => check())
  }, [])

  const onSearchChip = useCallback(
    (q: string) => {
      track('pack_search_clicked')
      setSearchPacks([])
      setLoading(true)
      fetch(`/api/public/packs/search?q=${encodeURIComponent(q)}`)
        .then((r) => {
          if (!r.ok) throw new Error('Invalid search')
          return r.json()
        })
        .then((d) => {
          setSearchPacks(d.packs ?? [])
          setActiveTab('all')
        })
        .catch(() => setSearchPacks([]))
        .finally(() => setLoading(false))
    },
    []
  )

  return (
    <>
      <div className="mb-4 overflow-x-auto">
        <div className="flex gap-2 pb-2">
          {SEARCH_CHIPS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onSearchChip(c.q)}
              className="shrink-0 px-3 py-1.5 rounded-full text-sm font-medium min-h-[44px] bg-white border border-slate-200 text-slate-700"
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {searchPacks !== null && (
        <section className="mb-6">
          <h2 className="text-sm font-medium text-slate-700 mb-2">Search results</h2>
          {searchPacks.length === 0 ? (
            <p className="text-sm text-slate-500">No packs match.</p>
          ) : (
            <div className="space-y-3">
              {searchPacks.slice(0, 6).map((p) => (
                <PackCard key={p.pack_code} p={p} onInstallClick={() => track('pack_directory_install_clicked')} />
              ))}
            </div>
          )}
        </section>
      )}

      {searchPacks === null && (
        <>
          <section className="mb-6">
            <h2 className="text-sm font-medium text-slate-700 mb-2">Featured</h2>
            {loading ? (
              <p className="text-sm text-slate-500">Loading…</p>
            ) : featured.length === 0 ? (
              <p className="text-sm text-slate-500">No featured packs.</p>
            ) : (
              <div className="space-y-3">
                {featured.slice(0, 6).map((p) => (
                  <PackCard
                    key={p.pack_code}
                    p={p}
                    onInstallClick={() => track('pack_featured_clicked')}
                    installLabel="Install"
                  />
                ))}
              </div>
            )}
          </section>

          <section className="mb-6">
            <h2 className="text-sm font-medium text-slate-700 mb-2">Trending this week</h2>
            {loading ? (
              <p className="text-sm text-slate-500">Loading…</p>
            ) : trending.length === 0 ? (
              <p className="text-sm text-slate-500">No trending packs yet.</p>
            ) : (
              <div className="space-y-3">
                {trending.slice(0, 6).map((p) => (
                  <PackCard
                    key={p.pack_code}
                    p={p}
                    onInstallClick={() => track('pack_trending_clicked')}
                    installLabel="Install"
                  />
                ))}
              </div>
            )}
          </section>

          <section className="mb-6">
            <h2 className="text-sm font-medium text-slate-700 mb-2">All packs</h2>
            {loading ? (
              <p className="text-sm text-slate-500">Loading…</p>
            ) : allPacks.length === 0 ? (
              <p className="text-sm text-slate-500">No packs found.</p>
            ) : (
              <div className="space-y-3">
                {allPacks.slice(0, 6).map((p) => (
                  <PackCard
                    key={p.pack_code}
                    p={p}
                    onInstallClick={() => track('pack_directory_install_clicked')}
                  />
                ))}
              </div>
            )}
            {allPacks.length > 6 && (
              <Link href="/public/packs" className="mt-2 inline-block text-sm text-slate-500 underline">
                Browse all packs
              </Link>
            )}
          </section>
        </>
      )}
    </>
  )
}
