'use client'

/**
 * Weekly summary. Collapsed by default. Calm copy; no technical terms.
 */

interface WeeklySummaryProps {
  tasksCompleted: number
  driftsPrevented: number
  authorityUpgrades: number
}

export function WeeklySummary({ tasksCompleted, driftsPrevented, authorityUpgrades }: WeeklySummaryProps) {
  const hasContent = tasksCompleted > 0 || driftsPrevented > 0 || authorityUpgrades > 0
  if (!hasContent) return null

  return (
    <details className="mb-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <summary className="min-h-[44px] cursor-pointer text-xs font-medium text-slate-700 flex items-center touch-manipulation">
        Last week
      </summary>
      <ul className="text-xs text-slate-600 space-y-1 mt-2" role="list">
        {tasksCompleted > 0 && (
          <li>
            You didn&apos;t have to touch {tasksCompleted} {tasksCompleted === 1 ? 'thing' : 'things'}.
          </li>
        )}
        {driftsPrevented > 0 && (
          <li>
            {driftsPrevented} {driftsPrevented === 1 ? 'issue' : 'issues'} fixed before{' '}
            {driftsPrevented === 1 ? 'it' : 'they'} escalated.
          </li>
        )}
        {authorityUpgrades > 0 && (
          <li>
            {authorityUpgrades} {authorityUpgrades === 1 ? 'task' : 'tasks'} now automatic.
          </li>
        )}
      </ul>
    </details>
  )
}
