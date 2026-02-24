/**
 * Browser introspection producer: ensure we have page introspection when starting a browser task.
 * When paired but missing: create durable DB request, emit introspection_requested, poll; on success mark fulfilled and emit introspection_fulfilled; on expiry mark expired and emit introspection_expired.
 */

import { addBreadcrumb } from '@/lib/utils/sentry-integration'
import type { PageIntrospection } from '@/lib/browser/plan/page-introspection'

export interface EnsureIntrospectionParams {
  userId: string
  browserTaskId?: string
  runId?: string
  url?: string
  /** When provided and paired but no introspection, create DB request, emit events, then poll */
  emitEvent?: (event: { kind: string; message: string; data?: Record<string, unknown> }) => Promise<void>
}

export interface EnsureIntrospectionResult {
  introspection: PageIntrospection | null
  paired: boolean
  needsYou?: 'pair_browser' | 'human_takeover' | 'introspection_pending'
  reason?: string
}

const POLL_INTERVAL_MS = 2000
const POLL_MAX_WAIT_MS = 10000

/**
 * Ensure we have page introspection for the user's paired browser session.
 * When paired but missing: emits introspection_pending (if emitEvent provided), polls for up to 10s.
 * Returns introspection if it appears; otherwise human_takeover with minimal instructions.
 */
export async function ensureIntrospection(
  params: EnsureIntrospectionParams
): Promise<EnsureIntrospectionResult> {
  const { userId, browserTaskId, url, emitEvent } = params
  try {
    const { getPageIntrospection } = await import('@/lib/browser/plan/page-introspection')
    let result = await getPageIntrospection({ userId, runId: undefined })
    addBreadcrumb(
      result.introspection ? 'introspection_available' : 'introspection_missing',
      'browser',
      'info',
      { userId, browserTaskId, url, paired: result.paired }
    )
    if (!result.paired) {
      return {
        introspection: null,
        paired: false,
        needsYou: 'pair_browser',
        reason: 'Pair your browser to enable page introspection.',
      }
    }
    if (result.introspection) {
      return { introspection: result.introspection, paired: true }
    }
    // Paired but no introspection: create durable DB request, emit events, poll
    let requestId: string | null = null
    try {
      const { createIntrospectionRequest, markFulfilled, markExpired } = await import('./introspection-request-db')
      requestId = await createIntrospectionRequest({
        userId,
        url,
        runId: params.runId,
        taskId: browserTaskId,
      })
    } catch (e) {
      addBreadcrumb('introspection_request_create_failed', 'browser', 'warning', { userId, error: String(e) })
    }
    if (emitEvent) {
      await emitEvent({
        kind: 'user_input_requested',
        message: 'Open the page in your paired browser; I\'ll detect it and continue.',
        data: {
          reason: 'introspection_pending',
          requestId: requestId ?? undefined,
          instructions: ['Open the page in your paired browser; I\'ll detect it and continue.', 'Then click Continue.'],
        },
      })
      if (requestId) {
        addBreadcrumb('introspection_requested', 'browser', 'info', { requestId, userId })
        await emitEvent({
          kind: 'info',
          message: 'Introspection requested.',
          data: { event: 'introspection_requested', requestId },
        })
      }
    }
    const deadline = Date.now() + POLL_MAX_WAIT_MS
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS))
      result = await getPageIntrospection({ userId, runId: undefined })
      if (result.introspection) {
        addBreadcrumb('introspection_available_after_poll', 'browser', 'info', { userId })
        if (requestId) {
          try {
            const { markFulfilled } = await import('./introspection-request-db')
            await markFulfilled(requestId)
          } catch (_) {}
          addBreadcrumb('introspection_fulfilled', 'browser', 'info', { requestId, userId })
          if (emitEvent) {
            await emitEvent({
              kind: 'info',
              message: 'Introspection received.',
              data: { event: 'introspection_fulfilled', requestId },
            })
          }
        }
        return { introspection: result.introspection, paired: true }
      }
    }
    if (requestId) {
      try {
        const { markExpired } = await import('./introspection-request-db')
        await markExpired(requestId)
      } catch (_) {}
      addBreadcrumb('introspection_expired', 'browser', 'info', { requestId, userId })
      if (emitEvent) {
        await emitEvent({
          kind: 'info',
          message: 'Introspection request expired.',
          data: { event: 'introspection_expired', requestId },
        })
      }
    }
    return {
      introspection: null,
      paired: true,
      needsYou: 'human_takeover',
      reason: 'Open the page in your paired browser, then click Continue.',
    }
  } catch (e) {
    addBreadcrumb('ensureIntrospection_error', 'browser', 'error', { userId, error: String(e) })
    return {
      introspection: null,
      paired: false,
      needsYou: 'pair_browser',
      reason: 'Could not load page data.',
    }
  }
}
