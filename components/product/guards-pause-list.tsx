'use client'

/**
 * PART 8: Show which guards pause first when limits hit
 */

import { useEffect, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Shield } from 'lucide-react'

interface GuardsPauseListProps {
  userId: string
}

export function GuardsPauseList({ userId }: GuardsPauseListProps) {
  const [guards, setGuards] = useState<Array<{
    id: string
    outcome: string
    importanceScore: number
  }>>([])

  useEffect(() => {
    fetch('/api/responsibilities/importance')
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data?.guards) {
          // Sort by importance (lowest first - these pause first)
          const sorted = [...data.guards].sort((a, b) => a.importanceScore - b.importanceScore)
          setGuards(sorted.slice(0, 5)) // Show top 5 that will pause first
        }
      })
      .catch(() => {})
  }, [])

  if (guards.length === 0) {
    return null
  }

  return (
    <div className="space-y-2 mt-4">
      <p className="text-xs font-medium text-slate-600 mb-2">These guards will pause first:</p>
      {guards.map((guard) => (
        <div key={guard.id} className="flex items-center justify-between p-2 bg-white rounded border border-red-100">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-slate-400" />
            <span className="text-sm text-slate-700">{guard.outcome}</span>
          </div>
          <Badge variant="outline" className="text-xs bg-amber-50 text-amber-700 border-amber-200">
            Pauses first
          </Badge>
        </div>
      ))}
    </div>
  )
}
