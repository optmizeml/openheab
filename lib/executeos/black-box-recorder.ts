/**
 * Black Box Recorder: Dev-only export of events, snapshot, and UI model for debugging.
 * 
 * Exports:
 * - eventsSorted JSON
 * - serverSnapshot
 * - uiModel
 * - timestamps
 * 
 * No prod exposure.
 */

import type { EventStore } from './event-store'
import type { ServerSnapshot } from './ui-model'
import type { UIModel } from './ui-model'
import type { SubmissionLock } from './submission-lock'
import type { SubmissionClock } from './ui-model'

export interface BlackBoxRecord {
  timestamp: string
  eventsSorted: Array<{
    id: string
    kind: string
    created_at: string
    runId?: string | null
    goalId?: string | null
    data?: Record<string, unknown>
    message?: string
  }>
  serverSnapshot: ServerSnapshot | null
  uiModel: {
    status: UIModel['status']
    title: string
    subtitle?: string
    anchor: string
    debug?: Record<string, unknown>
  }
  submissionLock: {
    locked: boolean
    submissionId: string | null
    submittedAt: number | null
    firstEventReceived: boolean
    runId: string | null
  }
  submissionClock: SubmissionClock
  metadata: {
    userAgent: string
    url: string
    viewport: { width: number; height: number }
  }
}

/**
 * Create a black box record from current state
 */
export function createBlackBoxRecord(
  eventStore: EventStore,
  serverSnapshot: ServerSnapshot | null,
  uiModel: UIModel,
  submissionLock: SubmissionLock,
  submissionClock: SubmissionClock
): BlackBoxRecord {
  return {
    timestamp: new Date().toISOString(),
    eventsSorted: eventStore.eventsSorted.map((e) => ({
      id: e.id,
      kind: e.kind,
      created_at: e.created_at,
      runId: e.runId,
      goalId: e.goalId,
      data: e.data,
      message: e.message,
    })),
    serverSnapshot,
    uiModel: {
      status: uiModel.status,
      title: uiModel.title,
      subtitle: uiModel.subtitle,
      anchor: uiModel.anchor,
      debug: uiModel.debug,
    },
    submissionLock: {
      locked: submissionLock.locked,
      submissionId: submissionLock.submissionId,
      submittedAt: submissionLock.submittedAt,
      firstEventReceived: submissionLock.firstEventReceived,
      runId: submissionLock.runId,
    },
    submissionClock,
    metadata: {
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
      url: typeof window !== 'undefined' ? window.location.href : '',
      viewport: {
        width: typeof window !== 'undefined' ? window.innerWidth : 0,
        height: typeof window !== 'undefined' ? window.innerHeight : 0,
      },
    },
  }
}

/**
 * Download black box record as JSON file
 */
export function downloadBlackBoxRecord(record: BlackBoxRecord): void {
  if (typeof window === 'undefined') return

  const blob = new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `black-box-${record.timestamp.replace(/:/g, '-')}.json`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
