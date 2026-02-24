'use client'

/**
 * Last 3 feed items. Collapsed by default on mobile. No technical wording.
 */

export interface RecentOutcomeItem {
  human_summary: string
  created_at: string
}

interface RecentOutcomesProps {
  items: RecentOutcomeItem[]
}

function formatTime(iso: string): string {
  try {
    const d = new Date(iso)
    const now = new Date()
    const diffMs = now.getTime() - d.getTime()
    const diffM = Math.floor(diffMs / 60000)
    if (diffM < 1) return 'Just now'
    if (diffM < 60) return `${diffM}m ago`
    const diffH = Math.floor(diffM / 60)
    if (diffH < 24) return `${diffH}h ago`
    const diffD = Math.floor(diffH / 24)
    if (diffD === 1) return 'Yesterday'
    if (diffD < 7) return `${diffD} days ago`
    return d.toLocaleDateString()
  } catch {
    return ''
  }
}

export function RecentOutcomes({ items }: RecentOutcomesProps) {
  if (!items.length) return null

  return (
    <details className="mb-4 rounded-lg border border-slate-200 bg-slate-50/80 p-3">
      <summary className="min-h-[44px] cursor-pointer text-sm font-medium text-slate-700 flex items-center touch-manipulation">
        Recent updates
      </summary>
      <ul className="mt-2 space-y-2 text-sm text-slate-600" role="list">
        {items.slice(0, 3).map((item, i) => (
          <li key={i}>
            <span>{item.human_summary}</span>
            <span className="ml-2 text-xs text-slate-500">{formatTime(item.created_at)}</span>
          </li>
        ))}
      </ul>
    </details>
  )
}
