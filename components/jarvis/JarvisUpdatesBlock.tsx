'use client'

/**
 * V13.9 — Consolidated "Updates" on mobile (feed + weekly); desktop can show same or separate.
 * Single collapsible "Updates", default collapsed. No big headers.
 */

export interface RecentOutcomeItem {
  human_summary: string
  created_at: string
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

interface JarvisUpdatesBlockProps {
  feedItems: RecentOutcomeItem[]
  tasksCompleted: number
  driftsPrevented: number
  authorityUpgrades: number
  /** Desktop: show as single block. Mobile: always single block. */
  variant?: 'mobile' | 'desktop'
}

export function JarvisUpdatesBlock({
  feedItems,
  tasksCompleted,
  driftsPrevented,
  authorityUpgrades,
  variant = 'mobile',
}: JarvisUpdatesBlockProps) {
  const hasFeed = feedItems.length > 0
  const hasWeekly = tasksCompleted > 0 || driftsPrevented > 0 || authorityUpgrades > 0
  if (!hasFeed && !hasWeekly) return null

  return (
    <details className="group py-2 border-t border-slate-100">
      <summary className="text-xs text-slate-500 cursor-pointer list-none min-h-[44px] flex items-center touch-manipulation">
        <span className="inline-block w-2 h-2 rounded-full bg-slate-300 group-open:bg-slate-400 mr-2" aria-hidden />
        Updates
      </summary>
      <div className="pt-2 pb-2 pl-4 space-y-3 text-sm text-slate-600">
        {hasFeed && (
          <ul className="space-y-1.5" role="list">
            {feedItems.slice(0, 3).map((item, i) => (
              <li key={i}>
                <span>{item.human_summary}</span>
                <span className="ml-2 text-xs text-slate-500">{formatTime(item.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
        {hasWeekly && (
          <ul className="text-xs text-slate-600 space-y-1" role="list">
            {tasksCompleted > 0 && (
              <li>You didn&apos;t have to touch {tasksCompleted} {tasksCompleted === 1 ? 'thing' : 'things'}.</li>
            )}
            {driftsPrevented > 0 && (
              <li>
                {driftsPrevented} {driftsPrevented === 1 ? 'issue' : 'issues'} fixed before{' '}
                {driftsPrevented === 1 ? 'it' : 'they'} escalated.
              </li>
            )}
            {authorityUpgrades > 0 && (
              <li>{authorityUpgrades} {authorityUpgrades === 1 ? 'task' : 'tasks'} now automatic.</li>
            )}
          </ul>
        )}
      </div>
    </details>
  )
}
