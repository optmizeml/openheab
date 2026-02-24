/**
 * useExecutionUI: Single state owner hook for hardened UI flow.
 * 
 * Owns:
 * - EventStore instance (stable across renders)
 * - SubmissionLock instance
 * - ServerSnapshot polling controller
 * - UIController watchdog + heartbeat + reconnect logic
 * 
 * All event ingestion must go through EventStore.
 * UIModel computed ONLY from deriveUIModel(state).
 * No component should derive state independently.
 */

import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { createEventStore, addEvents, type EventStore } from './event-store'
import { createSubmissionLock, lockSubmission, unlockSubmission, markFirstEventReceived, isLocked, shouldUnlock, type SubmissionLock } from './submission-lock'
import { fetchServerSnapshot, snapshotToEvents, type ServerSnapshot } from './server-snapshot'
import { calculateWatchdogState, type WatchdogState } from './ui-controller'
import { deriveUIModel, type UIModel, type UIModelInput, type IntentReceipt, type SubmissionClock } from './ui-model'
import { normalizeEvent } from './ui-event-tracing'
import { createBlackBoxRecord, downloadBlackBoxRecord } from './black-box-recorder'
import { createIntentEnvelope } from './intent-envelope'

export interface UseExecutionUIOptions {
  /** Initial server snapshot (from SSR or initial load) */
  initialSnapshot?: ServerSnapshot | null
  /** Current user ID */
  userId?: string
  /** Current session/domain identifier */
  sessionId?: string
}

export interface UseExecutionUIActions {
  /** Submit intent (acquires lock, creates receipt, connects stream) */
  submitIntent: (intent: string, options?: { source?: string; clientActionId?: string; [k: string]: unknown }) => Promise<void>
  /** Retry stream connection */
  retryStream: () => void
  /** Cancel current submission */
  cancelCurrent: () => void
  /** Export black box record (dev only) */
  exportBlackBox: () => void
  /** Approve execution */
  approve: (payload: { intentEnvelope: unknown; goalId?: string; runId?: string }) => Promise<void>
  /** Deny/cancel approval */
  deny: () => void
  /** Continue execution */
  continue: (payload: { runId: string; goalId: string; taskId?: string }) => Promise<void>
  /** Clarify intent */
  clarify: (payload: { goalId: string; runId: string; override: { id: string; intentText: string; title?: string } }) => Promise<void>
  /** Stop execution */
  stop: () => void
  /** Connect to execution stream (internal) */
  connectToExecutionStream: (goalId: string, runId: string | undefined, signal: AbortSignal, lastEventId?: string | null) => Promise<void>
}

export interface UseExecutionUIState {
  /** Sorted events from event store */
  eventsSorted: Array<{ id: string; kind: string; created_at: string; runId?: string | null; goalId?: string | null; data?: Record<string, unknown>; message?: string }>
  /** Stream connection status */
  streamStatus: 'connected' | 'reconnecting' | 'offline' | ''
  /** Connection health state */
  connectionState: 'normal' | 'degraded' | 'recovery'
  /** Submission lock state */
  submitLock: SubmissionLock
  /** Intent receipt */
  intentReceipt: IntentReceipt | null
  /** Server snapshot */
  serverSnapshot: ServerSnapshot | null
  /** Goal ID */
  goalId: string | null
  /** Run ID */
  runId: string | null
  /** Last event ID for SSE resume */
  lastEventId: string | null
  /** Intent envelope for approval */
  intentEnvelope: { userText: string; source: string; clientActionId: string; [k: string]: unknown } | null
  /** Needs you state */
  needsYou: { reason: string; instructions: string[]; runId: string; goalId: string; taskId?: string } | null
  /** Plan mismatch state */
  planMismatch: ServerSnapshot['planMismatch'] | null
  /** Approval required flag */
  approvalRequired: boolean
  /** Last heartbeat timestamp */
  lastHeartbeatAt: number | null
  /** Missed heartbeats count */
  missedHeartbeats: number
}

export interface UseExecutionUIReturn {
  /** Derived UI model */
  uiModel: UIModel
  /** Raw state */
  state: UseExecutionUIState
  /** Actions */
  actions: UseExecutionUIActions
  /** Watchdog state */
  watchdog: WatchdogState
}

export function useExecutionUI(options: UseExecutionUIOptions = {}): UseExecutionUIReturn {
  const { initialSnapshot, userId, sessionId } = options

  // Stable EventStore instance
  const [eventStore, setEventStore] = useState<EventStore>(() => createEventStore())
  
  // Submission lock
  const [submitLock, setSubmitLock] = useState<SubmissionLock>(() => createSubmissionLock())
  
  // Server snapshot
  const [serverSnapshot, setServerSnapshot] = useState<ServerSnapshot | null>(initialSnapshot || null)
  
  // Stream status
  const [streamStatus, setStreamStatus] = useState<'connected' | 'reconnecting' | 'offline' | ''>('')
  
  // Connection state
  const [connectionState, setConnectionState] = useState<'normal' | 'degraded' | 'recovery'>('normal')
  
  // Intent receipt
  const [intentReceipt, setIntentReceipt] = useState<IntentReceipt | null>(null)
  
  // Goal/Run IDs
  const [goalId, setGoalId] = useState<string | null>(null)
  const [runId, setRunId] = useState<string | null>(null)
  const [lastEventId, setLastEventId] = useState<string | null>(null)
  
  // Intent envelope
  const [intentEnvelope, setIntentEnvelope] = useState<{ userText: string; source: string; clientActionId: string; [k: string]: unknown } | null>(null)
  
  // Needs you / plan mismatch / approval
  const [needsYou, setNeedsYou] = useState<{ reason: string; instructions: string[]; runId: string; goalId: string; taskId?: string } | null>(null)
  const [planMismatch, setPlanMismatch] = useState<ServerSnapshot['planMismatch'] | null>(null)
  const [approvalRequired, setApprovalRequired] = useState(false)
  
  // Heartbeat tracking
  const [lastHeartbeatAt, setLastHeartbeatAt] = useState<number | null>(null)
  const [missedHeartbeats, setMissedHeartbeats] = useState(0)

  // Refs for stream control
  const executionStreamControllerRef = useRef<AbortController | null>(null)
  const snapshotPollIntervalRef = useRef<NodeJS.Timeout | null>(null)

  // Submission clock
  const submissionClock: SubmissionClock = useMemo(() => {
    const now = Date.now()
    return {
      submittedAt: submitLock.submittedAt,
      lastEventAt: eventStore.eventsSorted.length > 0 
        ? new Date(eventStore.eventsSorted[eventStore.eventsSorted.length - 1].created_at).getTime()
        : null,
      now,
    }
  }, [submitLock.submittedAt, eventStore.eventsSorted])

  // Watchdog state
  const watchdog = useMemo(() => {
    return calculateWatchdogState({
      submissionClock,
      submissionLock: submitLock,
      lastHeartbeatAt,
      missedHeartbeats,
      streamStatus,
      eventsCount: eventStore.eventsSorted.length,
      now: Date.now(),
    })
  }, [submissionClock, submitLock, lastHeartbeatAt, missedHeartbeats, streamStatus, eventStore.eventsSorted.length])

  // Update connection state from watchdog
  useEffect(() => {
    setConnectionState(watchdog.connectionState)
  }, [watchdog.connectionState])

  // Ingest event into event store
  const ingestEvent = useCallback((event: {
    id?: string
    kind: string
    data?: Record<string, unknown>
    message?: string
    created_at?: string
    runId?: string | null
    goalId?: string | null
    source?: 'sse' | 'snapshot'
  }) => {
    const normalized = normalizeEvent(
      {
        kind: event.kind,
        data: event.data,
        message: event.message,
      },
      event.runId ?? runId,
      event.goalId ?? goalId
    )
    
    // Use provided ID or normalized ID
    if (event.id) normalized.id = event.id
    if (event.created_at) normalized.created_at = event.created_at
    if (event.source) {
      normalized.data = { ...normalized.data, source: event.source }
    }

    setEventStore((store) => addEvents(store, [normalized]))
    
    // Update last event ID
    if (normalized.id) {
      setLastEventId(normalized.id)
    }

    // Update goal/run IDs from event
    if (normalized.goalId) setGoalId(normalized.goalId)
    if (normalized.runId) setRunId(normalized.runId)

    // Mark first event received if locked
    if (submitLock.locked && !submitLock.firstEventReceived && normalized.kind !== 'heartbeat') {
      setSubmitLock((lock) => markFirstEventReceived(lock, normalized.runId ?? undefined))
    }

    // Extract state from event
    if (normalized.kind === 'intent_receipt' || normalized.kind === 'intent_received') {
      setIntentReceipt({
        intentText: normalized.data?.intentText as string | undefined,
        parsedGoal: normalized.data?.parsedGoal as string | undefined,
        domain: normalized.data?.domain as string | undefined,
      })
    }

    if (normalized.kind === 'approval_required') {
      setApprovalRequired(true)
    }

    if (normalized.kind === 'user_input_requested') {
      setNeedsYou({
        reason: normalized.data?.reason as string || 'other',
        instructions: (normalized.data?.instructions as string[]) || [],
        runId: normalized.data?.runId as string,
        goalId: normalized.data?.goalId as string,
        taskId: normalized.data?.taskId as string | undefined,
      })
    }

    if (normalized.kind === 'plan_mismatch') {
      setPlanMismatch(normalized.data as ServerSnapshot['planMismatch'])
    }

    if (normalized.kind === 'execution_completed') {
      // Terminal - unlock submission
      setSubmitLock((lock) => unlockSubmission(lock))
    }

    if (normalized.kind === 'heartbeat') {
      setLastHeartbeatAt(Date.now())
      setMissedHeartbeats(0)
    }
  }, [runId, goalId, submitLock.locked])

  // Connect to execution stream
  const connectToExecutionStream = useCallback(async (
    goalIdParam: string,
    runIdParam: string | undefined,
    signal: AbortSignal,
    lastEventIdParam?: string | null
  ) => {
    setStreamStatus('reconnecting')
    
    try {
      const since = new Date(Date.now() - 60000).toISOString()
      const url = `/api/execution/stream?goalId=${goalIdParam}${runIdParam ? `&runId=${runIdParam}` : ''}${lastEventIdParam ? `&lastEventId=${lastEventIdParam}` : ''}&since=${since}`
      
      const response = await fetch(url)
      if (!response.ok) throw new Error(`Stream failed: ${response.status}`)

      const reader = response.body?.getReader()
      if (!reader) throw new Error('No reader')

      const decoder = new TextDecoder()
      let buffer = ''

      setStreamStatus('connected')

      while (true) {
        if (signal.aborted) break
        
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          
          try {
            const data = JSON.parse(line.substring(6))
            
            if (data.type === 'event' && data.event) {
              ingestEvent({
                id: data.event.id,
                kind: data.event.kind,
                data: data.event.data,
                message: data.event.message,
                created_at: data.event.ts || data.event.created_at,
                runId: data.event.data?.runId ?? runIdParam,
                goalId: data.event.data?.goalId ?? goalIdParam,
                source: 'sse',
              })
            } else if (data.type === 'heartbeat') {
              ingestEvent({
                kind: 'heartbeat',
                created_at: data.timestamp || new Date().toISOString(),
                source: 'sse',
              })
            }
          } catch (parseError) {
            console.warn('Failed to parse SSE data:', parseError)
          }
        }
      }
    } catch (error: any) {
      if (error.name !== 'AbortError') {
        setStreamStatus('offline')
        console.warn('Execution stream error:', error)
      }
    }
  }, [ingestEvent])

  // Server snapshot polling
  useEffect(() => {
    const shouldPoll = 
      (submitLock.locked && watchdog.timeSinceSubmit > 2000 && eventStore.eventsSorted.length === 0) ||
      streamStatus === 'reconnecting' ||
      streamStatus === 'offline' ||
      watchdog.connectionState === 'recovery'

    if (!shouldPoll) {
      if (snapshotPollIntervalRef.current) {
        clearInterval(snapshotPollIntervalRef.current)
        snapshotPollIntervalRef.current = null
      }
      return
    }

    const poll = async () => {
      const snapshot = await fetchServerSnapshot(goalId, runId)
      if (snapshot) {
        setServerSnapshot(snapshot)
        const syntheticEvents = snapshotToEvents(snapshot)
        syntheticEvents.forEach((event) => ingestEvent({
          id: event.id,
          kind: event.kind,
          data: event.data,
          message: event.message,
          created_at: event.created_at,
          runId: event.runId ?? undefined,
          goalId: event.goalId ?? undefined,
          source: 'snapshot',
        }))
      }
    }

    poll() // Initial poll
    const interval = setInterval(poll, streamStatus === 'offline' ? 5000 : 2000)
    snapshotPollIntervalRef.current = interval

    return () => {
      if (snapshotPollIntervalRef.current) {
        clearInterval(snapshotPollIntervalRef.current)
        snapshotPollIntervalRef.current = null
      }
    }
  }, [submitLock.locked, watchdog.timeSinceSubmit, eventStore.eventsSorted.length, streamStatus, watchdog.connectionState, goalId, runId, ingestEvent])

  // Retry stream function (defined before useEffect)
  const retryStream = useCallback(() => {
    if (!goalId) return
    if (executionStreamControllerRef.current) {
      executionStreamControllerRef.current.abort()
    }
    const ctrl = new AbortController()
    executionStreamControllerRef.current = ctrl
    connectToExecutionStream(goalId, runId || undefined, ctrl.signal, lastEventId)
  }, [goalId, runId, lastEventId, connectToExecutionStream])

  // Auto-reconnect from watchdog
  useEffect(() => {
    if (watchdog.shouldReconnect && goalId) {
      retryStream()
    }
  }, [watchdog.shouldReconnect, goalId, retryStream])

  // Unlock submission on timeout
  useEffect(() => {
    if (shouldUnlock(submitLock, Date.now())) {
      setSubmitLock((lock) => unlockSubmission(lock))
    }
  }, [submitLock])

  // Derive UI model
  const uiModel = useMemo(() => {
    return deriveUIModel({
      intentReceipt,
      submissionClock,
      streamStatus,
      eventStore,
      serverSnapshot,
      connectionState,
      preference: 'execute', // TODO: from props
      intentEnvelope,
      missedHeartbeats,
    })
  }, [intentReceipt, submissionClock, streamStatus, eventStore, serverSnapshot, connectionState, intentEnvelope, missedHeartbeats])

  // Actions
  const actions: UseExecutionUIActions = useMemo(() => ({
    submitIntent: async (intent: string, options = {}) => {
      if (isLocked(submitLock)) {
        console.warn('Submission locked, ignoring duplicate submit')
        return
      }

      const newLock = lockSubmission(submitLock)
      setSubmitLock(newLock)

      const envelope = createIntentEnvelope({
        userText: intent,
        source: (options.source as any) || 'chat_input',
        clientActionId: options.clientActionId || `client_${Date.now()}`,
        threadId: options.threadId as string | null | undefined,
        goalId: options.goalId as string | null | undefined,
        runId: options.runId as string | null | undefined,
        ...options,
      })

      setIntentEnvelope(envelope as unknown as { userText: string; source: string; clientActionId: string; [k: string]: unknown })
      
      // PHASE 1: Generate immediate local preview (<300ms)
      const { generateLocalPreview } = await import('./intent-receipt-preview')
      const localPreview = generateLocalPreview(intent, options.url as string | null | undefined)
      
      setIntentReceipt({
        intentText: intent,
        preview: {
          ...localPreview,
          isPreview: true,
        },
      })
      
      // PHASE 2: Fire preview API request in parallel (non-blocking)
      // Store intent in closure to check against current receipt
      const currentIntent = intent
      fetch('/api/preview-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ intent, url: options.url }),
      })
        .then((res) => res.ok ? res.json() : null)
        .then((previewData) => {
          if (previewData) {
            // Update receipt with backend preview (non-jarring update)
            // PHASE 6: Smooth transition - update preview without clearing UI state
            setIntentReceipt((prev) => {
              // Only update if still on the same intent (avoid stale updates)
              if (prev?.intentText === currentIntent) {
                return {
                  ...prev,
                  preview: {
                    ...prev.preview!,
                    ...previewData,
                    requested: currentIntent, // Ensure requested matches current intent
                    isPreview: false, // Backend preview is more accurate
                  },
                }
              }
              return prev
            })
          }
        })
        .catch(() => {
          // Preview API failure is non-critical, keep local preview
        })

      // Start stream connection (will be handled by component)
      // Component should call connectToExecutionStream after getting goalId/runId
    },

    retryStream,

    cancelCurrent: () => {
      setSubmitLock((lock) => unlockSubmission(lock))
      if (executionStreamControllerRef.current) {
        executionStreamControllerRef.current.abort()
        executionStreamControllerRef.current = null
      }
    },

    exportBlackBox: () => {
      const record = createBlackBoxRecord(
        eventStore,
        serverSnapshot,
        uiModel,
        submitLock,
        submissionClock
      )
      downloadBlackBoxRecord(record)
    },

    approve: async (payload) => {
      const envelope = payload.intentEnvelope
      if (!envelope || typeof (envelope as any).userText !== 'string') return
      
      const targetRunId = payload.runId ?? runId
      const idemKey = targetRunId ? `approve-${targetRunId}` : `approve-${payload.goalId ?? goalId}`
      
      try {
        const res = await fetch('/api/execution/approve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idemKey },
          body: JSON.stringify(envelope),
        })
        const data = await res.json().catch(() => ({}))
        if (data.goalId) {
          setApprovalRequired(false)
          setGoalId(data.goalId)
          setRunId(data.runId)
          // Connect execution stream
          const ctrl = new AbortController()
          executionStreamControllerRef.current = ctrl
          connectToExecutionStream(data.goalId, data.runId, ctrl.signal, lastEventId ?? null)
        }
      } catch (e) {
        console.error('Approve failed', e)
      }
    },

    deny: () => {
      setApprovalRequired(false)
    },

    continue: async (payload) => {
      try {
        const res = await fetch('/api/execution/resume', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': `resume-${payload.runId}` },
          body: JSON.stringify({ runId: payload.runId, goalId: payload.goalId, taskId: payload.taskId }),
        })
        const data = await res.json().catch(() => ({}))
        if (res.ok && (data.ok || data.status === 'resuming' || data.status === 'continued')) {
          setNeedsYou(null)
          // Connect execution stream
          const ctrl = new AbortController()
          executionStreamControllerRef.current = ctrl
          connectToExecutionStream(payload.goalId, payload.runId, ctrl.signal, lastEventId)
        }
      } catch (e) {
        console.error('Continue failed', e)
      }
    },

    clarify: async (payload) => {
      try {
        const res = await fetch('/api/intent/override', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ goalId: payload.goalId, runId: payload.runId, override: payload.override }),
        })
        if (res.ok) {
          setPlanMismatch(null)
        }
      } catch (e) {
        console.error('Clarify failed', e)
      }
    },

    stop: async () => {
      try {
        await fetch('/api/goals/stop-all', { method: 'POST' })
        actions.cancelCurrent()
      } catch (e) {
        console.error('Stop failed', e)
      }
    },

    connectToExecutionStream,
  }), [submitLock, retryStream, connectToExecutionStream, eventStore, serverSnapshot, uiModel, submissionClock, goalId, runId, lastEventId])

  // State
  const state: UseExecutionUIState = useMemo(() => ({
    eventsSorted: eventStore.eventsSorted,
    streamStatus,
    connectionState,
    submitLock,
    intentReceipt,
    serverSnapshot,
    goalId,
    runId,
    lastEventId,
    intentEnvelope,
    needsYou,
    planMismatch,
    approvalRequired,
    lastHeartbeatAt,
    missedHeartbeats,
  }), [
    eventStore.eventsSorted,
    streamStatus,
    connectionState,
    submitLock,
    intentReceipt,
    serverSnapshot,
    goalId,
    runId,
    lastEventId,
    intentEnvelope,
    needsYou,
    planMismatch,
    approvalRequired,
    lastHeartbeatAt,
    missedHeartbeats,
  ])

  return {
    uiModel,
    state,
    actions,
    watchdog,
  }
}
