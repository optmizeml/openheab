'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { useSearchParams, useRouter } from 'next/navigation'

function trackDirectoryViewed() {
  fetch('/api/metrics/onboarding-event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ eventType: 'template_directory_viewed' }),
  }).catch(() => {})
}

function trackInstallClicked() {
  fetch('/api/metrics/onboarding-event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ eventType: 'template_directory_install_clicked' }),
  }).catch(() => {})
}

const CATEGORIES = [
  { id: '', label: 'All' },
  { id: 'email', label: 'Email' },
  { id: 'billing', label: 'Billing' },
  { id: 'support', label: 'Support' },
  { id: 'dev', label: 'Dev' },
  { id: 'general', label: 'General' },
] as const

const SORTS = [
  { id: 'popular', label: 'Popular' },
  { id: 'newest', label: 'Newest' },
  { id: 'reliable', label: 'Reliable' },
] as const

function scheduleLine(schedule: string): string {
  if (schedule.startsWith('DAILY@')) {
    const time = schedule.slice(6)
    return `Daily at ${time.replace(':', ':')}`
  }
  if (schedule.startsWith('WEEKLY@')) {
    const parts = schedule.split('@')
    const day = parts[1] ?? 'day'
    const time = parts[2] ?? ''
    return `Weekly on ${day} at ${time}`
  }
  if (schedule.startsWith('EVERY@')) {
    const m = schedule.match(/EVERY@(\d+)m/)
    const min = m?.[1] ?? '60'
    return `Every ${min} minutes`
  }
  return 'On schedule'
}

function requiredSystemLabel(category: string): string {
  const labels: Record<string, string> = {
    email: 'Works with email',
    billing: 'Works with billing',
    support: 'Works with support',
    dev: 'Works with dev tools',
    deploy: 'Works with deploy',
    general: 'Works with your systems',
  }
  return labels[category] ?? labels.general
}

type TemplateItem = {
  template_code: string
  title: string
  summary: string
  schedule: string
  category: string
  required_system_category: string
  share_count: number
  install_count: number
  quality_score: number
  creator_code: string | null
}

export function TemplatesDirectoryClient() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const category = searchParams.get('category') ?? ''
  const sort = searchParams.get('sort') ?? 'popular'
  const page = Number(searchParams.get('page')) || 1

  const [loading, setLoading] = useState(true)
  const [templates, setTemplates] = useState<TemplateItem[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadTemplates = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (category) params.set('category', category)
      params.set('sort', sort)
      params.set('page', String(page))
      const res = await fetch(`/api/public/templates?${params}`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error ?? 'Failed to load')
        return
      }
      setTemplates(data.templates ?? [])
      setHasMore(data.has_more ?? false)
    } catch {
      setError('Something went wrong')
    } finally {
      setLoading(false)
    }
  }, [category, sort, page])

  useEffect(() => {
    void loadTemplates()
  }, [loadTemplates])

  useEffect(() => {
    trackDirectoryViewed()
  }, [])

  const setCategory = useCallback(
    (cat: string) => {
      const params = new URLSearchParams(searchParams.toString())
      if (cat) params.set('category', cat)
      else params.delete('category')
      params.delete('page')
      router.push(`/public/templates?${params}`)
    },
    [router, searchParams]
  )

  const setSort = useCallback(
    (s: string) => {
      const params = new URLSearchParams(searchParams.toString())
      params.set('sort', s)
      params.delete('page')
      router.push(`/public/templates?${params}`)
    },
    [router, searchParams]
  )

  return (
    <>
      <div className="mb-4 overflow-x-auto">
        <div className="flex gap-2 pb-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-sm font-medium min-h-[44px] ${
                category === cat.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-4 flex gap-2">
        {SORTS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSort(s.id)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium min-h-[44px] ${
              sort === s.id
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {loading && <p className="text-sm text-slate-500">Loading…</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!loading && !error && templates.length === 0 && (
        <p className="text-sm text-slate-500">No routines found.</p>
      )}

      {!loading && !error && templates.length > 0 && (
        <div className="space-y-3">
          {templates.slice(0, 6).map((t) => (
            <div key={t.template_code} className="rounded-lg border border-slate-200 bg-white p-3">
              <h2 className="text-sm font-medium text-slate-900">{t.title}</h2>
              <p className="text-xs text-slate-600 mt-1">{t.summary}</p>
              <p className="text-xs text-slate-500 mt-1">{scheduleLine(t.schedule)}</p>
              <p className="text-xs text-slate-500 mt-1">{requiredSystemLabel(t.required_system_category)}</p>
              <div className="mt-3 flex gap-2">
                <Link
                  href={`/public/routine/${t.template_code}/install`}
                  onClick={() => trackInstallClicked()}
                  className="min-h-[44px] flex-1 flex items-center justify-center rounded-lg bg-slate-900 text-white text-sm font-medium"
                >
                  Install
                </Link>
                <Link
                  href={`/public/routine/${t.template_code}`}
                  className="min-h-[44px] px-4 flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 text-sm font-medium"
                >
                  View
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {hasMore && templates.length >= 6 && (
        <p className="mt-4 text-sm text-slate-500 text-center">
          Showing first 6. <Link href={`/public/templates?category=${category}&sort=${sort}&page=${page + 1}`} className="underline">Load more</Link>
        </p>
      )}
    </>
  )
}
