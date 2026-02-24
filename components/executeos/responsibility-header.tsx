/**
 * Responsibility Header
 * 
 * PHASE 4: Replace chat-like cues with responsibility cues
 * Shows: Current responsibility title, status, Proof button, Stop all
 */

'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Square, FileText, Circle, Bug } from 'lucide-react'
import Link from 'next/link'
import { OpenHeabLogo } from '@/components/brand/OpenHeabLogo'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { WIDGET_CONTRACTS, hasRequiredContext } from '@/lib/executeos/widget-contract'
import { logWidgetClick } from '@/lib/executeos/widget-click-log'

export interface ResponsibilityHeaderProps {
  userId: string
  currentResponsibility?: {
    title: string
    status: 'idle' | 'thinking' | 'planning' | 'executing' | 'paused' | 'completed'
    goalId?: string
    runId?: string
  }
  /** When present and matches current responsibility, shown instead of status-based label (e.g. "Done — proof attached.") */
  terminalStatusLabel?: string | null
  onStopAll?: () => void
  onShowProof?: (goalId?: string, runId?: string) => void
}

export function ResponsibilityHeader({
  userId,
  currentResponsibility,
  terminalStatusLabel,
  onStopAll,
  onShowProof,
}: ResponsibilityHeaderProps) {
  const [activeGoalsCount, setActiveGoalsCount] = useState(0)
  const [status, setStatus] = useState<'idle' | 'active' | 'paused'>('idle')

  useEffect(() => {
    // Poll for active goals
    const poll = async () => {
      try {
        const response = await fetch('/api/goals?status=running,pending')
        if (response.ok) {
          const data = await response.json()
          const count = (data.goals || []).length
          setActiveGoalsCount(count)
          setStatus(count > 0 ? 'active' : 'idle')
        }
      } catch (error) {
        console.error('Failed to fetch active goals:', error)
      }
    }

    poll()
    const interval = setInterval(poll, 5000)
    return () => clearInterval(interval)
  }, [])

  const proofContract = WIDGET_CONTRACTS.proof
  const stopContract = WIDGET_CONTRACTS.stop_all
  const proofContext = { goalId: currentResponsibility?.goalId, runId: currentResponsibility?.runId }
  const proofDisabled = !hasRequiredContext(proofContract, proofContext)

  const handleStopAllClick = () => {
    const clientActionId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `stop_${Date.now()}`
    logWidgetClick({
      widgetId: stopContract.widgetId,
      label: stopContract.label,
      clientActionId,
      threadId: null,
      goalId: currentResponsibility?.goalId ?? null,
      runId: currentResponsibility?.runId ?? null,
      payload: { activeGoalsCount },
      resolvedContext: {},
    })
    const msg = activeGoalsCount > 0
      ? `Pause ${activeGoalsCount} active guard(s)? You can resume from each guard.`
      : 'Pause all active guards?'
    if (window.confirm(msg)) onStopAll?.()
  }

  const handleProofClick = () => {
    const clientActionId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `proof_${Date.now()}`
    logWidgetClick({
      widgetId: proofContract.widgetId,
      label: proofContract.label,
      clientActionId,
      threadId: currentResponsibility?.goalId ?? null,
      goalId: currentResponsibility?.goalId ?? null,
      runId: currentResponsibility?.runId ?? null,
      payload: {},
      resolvedContext: { goalId: currentResponsibility?.goalId, runId: currentResponsibility?.runId },
    })
    onShowProof?.(currentResponsibility?.goalId, currentResponsibility?.runId)
  }

  const statusColor = status === 'active' ? 'bg-green-500' : status === 'paused' ? 'bg-yellow-500' : 'bg-slate-300'
  const statusText =
    terminalStatusLabel != null && terminalStatusLabel !== ''
      ? terminalStatusLabel
      : currentResponsibility?.status === 'executing'
      ? 'Protecting'
      : currentResponsibility?.status === 'paused'
      ? 'Needs you'
      : currentResponsibility?.status === 'completed'
      ? 'Protected'
      : currentResponsibility?.status === 'thinking'
      ? 'Checking'
      : currentResponsibility?.status === 'planning'
      ? 'Planning'
      : activeGoalsCount > 0
      ? `${activeGoalsCount} active`
      : 'Ready'

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/60">
      <div className="flex h-14 items-center px-4 sm:px-6 lg:px-8">
        {/* Left: Logo + Current Responsibility */}
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className="flex-shrink-0 hidden sm:block">
            <OpenHeabLogo showSymbol size="sm" variant="dark" />
          </div>
          <div className="flex items-center gap-2 min-w-0">
            {currentResponsibility ? (
              <>
                <span className="text-sm font-medium text-slate-900 dark:text-[#F5F7FA] truncate">
                  {currentResponsibility.title}
                </span>
                <Badge
                  variant="outline"
                  className="text-xs bg-slate-50 dark:bg-[#1A222C] text-slate-600 dark:text-[#9CA3AF] border-slate-200 dark:border-[#1A222C] flex-shrink-0"
                >
                  {currentResponsibility.status === 'executing'
                    ? 'Protecting'
                    : currentResponsibility.status === 'paused'
                    ? 'Needs attention'
                    : currentResponsibility.status === 'completed'
                    ? 'Protected'
                    : currentResponsibility.status}
                </Badge>
              </>
            ) : (
              <OpenHeabLogo showSymbol={false} size="sm" variant="dark" />
            )}
          </div>
        </div>

        {/* Center: Status */}
        <div className="flex items-center gap-2 px-4">
          <Circle className={`h-2 w-2 ${statusColor} rounded-full`} />
          <span className="text-xs text-slate-600 dark:text-[#9CA3AF]">
            {!currentResponsibility && status === 'idle' ? 'Stable.' : statusText}
          </span>
        </div>

        {/* Right: Trace + Proof + Stop All (Phase 17) — Step 2: contract + tooltip + aria + log */}
        <div className="flex items-center gap-2">
          {currentResponsibility?.goalId && (
            <>
              <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5" asChild>
                <Link href={`/goals/${currentResponsibility.goalId}/trace`} className="inline-flex items-center gap-1.5" aria-label="View trace" title="View run trace">
                  <Bug className="h-3.5 w-3.5" />
                  Trace
                </Link>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleProofClick}
                disabled={proofDisabled}
                className="h-8 text-xs gap-1.5"
                aria-label={proofContract.label}
                title={proofContract.description}
              >
                <FileText className="h-3.5 w-3.5" />
                Proof
              </Button>
            </>
          )}
          
          <Button
            variant="outline"
            size="sm"
            onClick={handleStopAllClick}
            className="h-8 text-xs gap-1.5 text-red-600 hover:text-red-700 hover:bg-red-50"
            aria-label={stopContract.label}
            title={activeGoalsCount > 0 ? `${stopContract.description} (${activeGoalsCount} running)` : stopContract.description}
          >
            <Square className="h-3.5 w-3.5" />
            Stop all
          </Button>
        </div>
      </div>
    </header>
  )
}
