'use client'

/**
 * RULE 1-7: Operator Message Display Component
 * 
 * Displays professional operator-grade messages with:
 * - Confidence indicators (RULE 3)
 * - Time expectations (RULE 4)
 * - Blocked guidance (RULE 5)
 * - Completion reports (RULE 6)
 */

import { CheckCircle2, Clock, AlertCircle, Loader2, Info } from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import type { OperatorMessage, ConfidenceLevel } from '@/lib/executeos/operator-messages'

interface OperatorMessageDisplayProps {
  message: OperatorMessage
  className?: string
}

export function OperatorMessageDisplay({ message, className }: OperatorMessageDisplayProps) {
  const stageConfig = getStageConfig(message.stage)
  
  return (
    <div className={cn('space-y-2', className)}>
      {/* Main message */}
      <div className={cn(
        'flex items-start gap-3 p-3 rounded-lg',
        stageConfig.bgColor,
        stageConfig.borderColor && `border ${stageConfig.borderColor}`
      )}>
        {stageConfig.icon}
        <div className="flex-1 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <p className={cn('text-sm font-medium', stageConfig.textColor)}>
              {message.summary}
            </p>
            {/* RULE 3: Confidence indicator */}
            {message.confidence && (
              <ConfidenceBadge level={message.confidence} />
            )}
            {/* RULE 4: Time expectation */}
            {message.timeExpectation && (
              <TimeExpectationBadge expectation={message.timeExpectation} />
            )}
          </div>
          
          {message.detail && (
            <p className={cn('text-xs', stageConfig.detailColor)}>
              {message.detail}
            </p>
          )}
        </div>
      </div>

      {/* RULE 5: Blocked guidance */}
      {message.blockedGuidance && (
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="pt-4 pb-4 space-y-3">
            <div>
              <p className="text-xs font-semibold text-amber-900 mb-1">What happened:</p>
              <p className="text-sm text-amber-800">{message.blockedGuidance.whatHappened}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-amber-900 mb-1">What you need to do:</p>
              <p className="text-sm text-amber-800">{message.blockedGuidance.whatYouNeedToDo}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-amber-900 mb-1">What happens after:</p>
              <p className="text-sm text-amber-800">{message.blockedGuidance.whatHappensAfter}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* RULE 6: Completion report */}
      {message.completionReport && (
        <Card className="border-emerald-200 bg-emerald-50">
          <CardContent className="pt-4 pb-4 space-y-3">
            <div>
              <p className="text-xs font-semibold text-emerald-900 mb-1">Outcome:</p>
              <p className="text-sm text-emerald-800">{message.completionReport.outcome}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-emerald-900 mb-1">Proof:</p>
              <p className="text-sm text-emerald-800">{message.completionReport.proof}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-emerald-900 mb-1">Impact:</p>
              <p className="text-sm text-emerald-800">{message.completionReport.impact}</p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function ConfidenceBadge({ level }: { level: ConfidenceLevel }) {
  const config = {
    high: { label: 'Confirmed', className: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
    medium: { label: 'Looks correct', className: 'bg-blue-100 text-blue-700 border-blue-200' },
    low: { label: 'Needs review', className: 'bg-amber-100 text-amber-700 border-amber-200' },
  }[level]

  return (
    <Badge variant="outline" className={cn('text-xs', config.className)}>
      {config.label}
    </Badge>
  )
}

function TimeExpectationBadge({ expectation }: { expectation: '<5s' | '5-30s' | '>30s' }) {
  const config = {
    '<5s': { label: 'Quick', className: 'bg-slate-100 text-slate-600 border-slate-200' },
    '5-30s': { label: 'A moment', className: 'bg-blue-100 text-blue-600 border-blue-200' },
    '>30s': { label: 'Up to a minute', className: 'bg-amber-100 text-amber-600 border-amber-200' },
  }[expectation]

  return (
    <Badge variant="outline" className={cn('text-xs', config.className)}>
      <Clock className="h-3 w-3 mr-1" />
      {config.label}
    </Badge>
  )
}

function getStageConfig(stage: OperatorMessage['stage']) {
  switch (stage) {
    case 'planning':
      return {
        icon: <Loader2 className="h-4 w-4 animate-spin text-blue-500" />,
        bgColor: 'bg-blue-50',
        borderColor: 'border-blue-200',
        textColor: 'text-blue-900',
        detailColor: 'text-blue-700',
      }
    case 'acting':
      return {
        icon: <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />,
        bgColor: 'bg-indigo-50',
        borderColor: 'border-indigo-200',
        textColor: 'text-indigo-900',
        detailColor: 'text-indigo-700',
      }
    case 'waiting':
      return {
        icon: <Clock className="h-4 w-4 text-amber-500" />,
        bgColor: 'bg-amber-50',
        borderColor: 'border-amber-200',
        textColor: 'text-amber-900',
        detailColor: 'text-amber-700',
      }
    case 'verifying':
      return {
        icon: <Info className="h-4 w-4 text-purple-500" />,
        bgColor: 'bg-purple-50',
        borderColor: 'border-purple-200',
        textColor: 'text-purple-900',
        detailColor: 'text-purple-700',
      }
    case 'completed':
      return {
        icon: <CheckCircle2 className="h-4 w-4 text-emerald-500" />,
        bgColor: 'bg-emerald-50',
        borderColor: 'border-emerald-200',
        textColor: 'text-emerald-900',
        detailColor: 'text-emerald-700',
      }
    case 'blocked':
      return {
        icon: <AlertCircle className="h-4 w-4 text-amber-500" />,
        bgColor: 'bg-amber-50',
        borderColor: 'border-amber-200',
        textColor: 'text-amber-900',
        detailColor: 'text-amber-700',
      }
    case 'recovered':
      return {
        icon: <CheckCircle2 className="h-4 w-4 text-blue-500" />,
        bgColor: 'bg-blue-50',
        borderColor: 'border-blue-200',
        textColor: 'text-blue-900',
        detailColor: 'text-blue-700',
      }
    case 'failed':
      return {
        icon: <AlertCircle className="h-4 w-4 text-red-500" />,
        bgColor: 'bg-red-50',
        borderColor: 'border-red-200',
        textColor: 'text-red-900',
        detailColor: 'text-red-700',
      }
  }
}
