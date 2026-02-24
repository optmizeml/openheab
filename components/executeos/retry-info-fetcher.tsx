'use client'

import { useEffect, useState } from 'react'
import { RetryPolicyDisplay } from './retry-policy-display'

interface RetryInfoFetcherProps {
  runId: string
  /** Inject fetch for tests; defaults to global fetch */
  fetcher?: typeof fetch
}

export function RetryInfoFetcher({ runId, fetcher = typeof globalThis !== 'undefined' ? globalThis.fetch : undefined! }: RetryInfoFetcherProps) {
  const [retryInfo, setRetryInfo] = useState<{
    retryAttempts?: number
    fallbacksAttempted?: string[]
    nextRetryAt?: string
    maxRetries?: number
  } | null>(null)

  useEffect(() => {
    if (!runId || !fetcher) return
    if (process.env.NODE_ENV === 'test') return

    fetcher(`/api/runs/${runId}/retry-info`)
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data) {
          setRetryInfo(data)
        }
      })
      .catch(() => {
        // Ignore errors
      })
  }, [runId])

  if (!retryInfo) {
    return null
  }

  return (
    <RetryPolicyDisplay
      runId={runId}
      retryAttempts={retryInfo.retryAttempts}
      fallbacksAttempted={retryInfo.fallbacksAttempted}
      nextRetryAt={retryInfo.nextRetryAt}
      maxRetries={retryInfo.maxRetries}
    />
  )
}
