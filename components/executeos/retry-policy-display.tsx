'use client'

/**
 * PHASE 5: Retry Policy Visibility
 * 
 * On blocked runs show:
 * - Retry attempts
 * - Fallbacks attempted
 * - Next retry time
 */

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { RefreshCw, Clock, AlertCircle } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'

interface RetryPolicyDisplayProps {
  runId: string
  retryAttempts?: number
  fallbacksAttempted?: string[]
  nextRetryAt?: string
  maxRetries?: number
}

export function RetryPolicyDisplay({
  runId,
  retryAttempts = 0,
  fallbacksAttempted = [],
  nextRetryAt,
  maxRetries = 3,
}: RetryPolicyDisplayProps) {
  const retriesRemaining = maxRetries - retryAttempts
  const hasMoreRetries = retriesRemaining > 0

  return (
    <Card className="border-amber-200 bg-amber-50/50">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <RefreshCw className="h-4 w-4" />
          Retry Policy
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Retry Attempts */}
        <div className="flex items-center justify-between">
          <span className="text-sm text-slate-700">Retry attempts:</span>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="bg-white">
              {retryAttempts} / {maxRetries}
            </Badge>
            {hasMoreRetries ? (
              <span className="text-xs text-slate-600">
                {retriesRemaining} remaining
              </span>
            ) : (
              <span className="text-xs text-amber-700 flex items-center gap-1">
                <AlertCircle className="h-3 w-3" />
                Max retries reached
              </span>
            )}
          </div>
        </div>

        {/* Fallbacks Attempted */}
        {fallbacksAttempted.length > 0 && (
          <div>
            <span className="text-sm text-slate-700 mb-1 block">Fallbacks attempted:</span>
            <div className="flex flex-wrap gap-1">
              {fallbacksAttempted.map((fallback, i) => (
                <Badge key={i} variant="outline" className="text-xs bg-white">
                  {fallback}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {/* Next Retry Time */}
        {nextRetryAt && hasMoreRetries && (
          <div className="flex items-center gap-2 pt-2 border-t border-amber-200">
            <Clock className="h-4 w-4 text-amber-600" />
            <span className="text-sm text-slate-700">
              Next retry: {formatDistanceToNow(new Date(nextRetryAt), { addSuffix: true })}
            </span>
          </div>
        )}

        {!hasMoreRetries && (
          <div className="pt-2 border-t border-amber-200">
            <p className="text-xs text-amber-700">
              All retry attempts exhausted. Manual intervention required.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
