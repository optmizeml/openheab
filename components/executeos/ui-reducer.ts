/**
 * Single deterministic UI reducer: event → next state.
 * Every event has id, kind, created_at, runId/goalId (event-level tracing).
 * Widgets are pure: chips => setInput, explain => toggle, approve => POST approve, continue => POST resume, stop => STOP ALL.
 */

import type { TracedEvent } from '@/lib/executeos/ui-event-tracing'
import { normalizeEvent } from '@/lib/executeos/ui-event-tracing'

export type { TracedEvent }

export interface UiReducerState {
  intentReceipt: { intentText?: string; parsedGoal?: string; domain?: string } | null
  executionPreview: { stepTitle?: string; message?: string } | null
  approvalRequired: boolean
  intentEnvelope: { userText: string; source: string; clientActionId: string; [k: string]: unknown } | null
  needsYou: { reason: string; instructions: string[]; runId: string; goalId: string; taskId?: string } | null
  planMismatch: {
    goalId: string
    runId: string
    alignment: { aligned: boolean; suggestion?: string; reason?: string; firstStepSummary?: string }
    intentText: string
    options: { id: string; title?: string; label?: string; intentText: string }[]
  } | null
  streamStatus: 'connected' | 'reconnecting' | 'offline' | ''
  runId: string | null
  goalId: string | null
  /** For SSE Last-Event-ID resume */
  lastEventId: string | null
  events: TracedEvent[]
  /** RULE 4: Track processed event IDs to prevent duplicates */
  processedEventIds: Set<string>
  /** RULE 1: NO SILENCE GUARANTEE - Time tracking */
  submittedAt: number | null
  lastEventAt: number | null
  /** RULE 3: HEARTBEAT tracking */
  missedHeartbeats: number
  lastHeartbeatExpectedAt: number | null
  /** RULE 1: Connection state for DEGRADED/RECOVERY */
  connectionState: 'normal' | 'degraded' | 'recovery'
  terminalSnapshot: {
    runId: string
    goalId: string
    terminal: string
    proofAnchorCount?: number
    verificationInstructions?: string
    receiptSummary?: string
  } | null
  lastError: { message: string } | null
  /** Explain drawer open — toggle only, no fetch */
  explainOpen: boolean
  loading: boolean
  /** Approve button disabled while request in flight; idempotency prevents double run */
  approvePending: boolean
  /** Continue button disabled while request in flight; "Resuming now…" */
  continuePending: boolean
  responsibilityStatus: 'idle' | 'thinking' | 'planning' | 'executing' | 'paused' | 'completed'
  /** Action selector: concrete action chosen (so UI can show "Here's what I'll do") */
  selectedAction: import('@/lib/executeos/action-selector').SelectedAction | null
  /** Clarify flow: question + chips that set input (not submit) */
  clarification: { question: string; suggestedOptions?: string[] } | null
  /** Operator Contract: UI update at least every 2s; execution stream heartbeat sets this so we re-render. */
  lastHeartbeatAt: number | null
}

export type UiReducerEvent =
  | { kind: 'intent_receipt'; data?: { intentText?: string; parsedGoal?: string; domain?: string } }
  | { kind: 'execution_preview'; data?: { stepTitle?: string; message?: string } }
  | { kind: 'approval_required'; data?: { intentEnvelope?: UiReducerState['intentEnvelope'] } }
  | { kind: 'user_input_requested'; data?: { reason?: string; instructions?: string[]; runId?: string; goalId?: string; taskId?: string } }
  | { kind: 'plan_mismatch'; data?: UiReducerState['planMismatch'] }
  | { kind: 'execution_paused'; data?: { goalId?: string; runId?: string; alignmentFailed?: boolean; options?: { id: string; title?: string; label?: string; intentText: string }[]; suggestion?: string; intentText?: string } }
  | { kind: 'execution_resumed' }
  | { kind: 'execution_completed'; data?: { terminal?: string; runId?: string; goalId?: string } }
  | { kind: 'error'; data?: { message?: string } }
  | { kind: 'stream_status'; data?: { status: UiReducerState['streamStatus'] } }
  | { kind: 'append_events'; data?: { events: Array<{ kind: string; data?: Record<string, unknown>; message?: string; id?: string; created_at?: string; runId?: string | null; goalId?: string | null }> } }
  | { kind: 'set_last_event_id'; data?: { id: string | null } }
  | { kind: 'set_goal_run'; data?: { goalId: string | null; runId: string | null; status?: UiReducerState['responsibilityStatus'] } }
  | { kind: 'set_loading'; data?: { loading: boolean } }
  | { kind: 'set_explain_open'; data?: { open: boolean } }
  | { kind: 'set_approve_pending'; data?: { pending: boolean } }
  | { kind: 'set_continue_pending'; data?: { pending: boolean } }
  | { kind: 'stop_completed' }
  | { kind: 'clear_approval' }
  | { kind: 'action_selected'; data?: { selectedAction: import('@/lib/executeos/action-selector').SelectedAction | null } }
  | { kind: 'clarification_requested'; data?: { question: string; suggestedOptions?: string[] } }
  | { kind: 'suggestions_ready'; data?: { options?: unknown[] } }
  | { kind: 'stream_heartbeat'; data?: { timestamp?: string } }
  | { kind: 'set_submitted_at'; data?: { timestamp: number | null } }
  | { kind: 'set_connection_state'; data?: { state: 'normal' | 'degraded' | 'recovery' } }
  | { kind: 'set_missed_heartbeats'; data?: { count: number } }

const initialState: UiReducerState = {
  intentReceipt: null,
  executionPreview: null,
  approvalRequired: false,
  intentEnvelope: null,
  needsYou: null,
  planMismatch: null,
  streamStatus: '',
  runId: null,
  goalId: null,
  lastEventId: null,
  events: [],
  terminalSnapshot: null,
  lastError: null,
  explainOpen: false,
  loading: false,
  approvePending: false,
  continuePending: false,
  responsibilityStatus: 'idle',
  selectedAction: null,
  clarification: null,
  lastHeartbeatAt: null,
  processedEventIds: new Set<string>(),
  submittedAt: null,
  lastEventAt: null,
  missedHeartbeats: 0,
  lastHeartbeatExpectedAt: null,
  connectionState: 'normal',
}

export function reducer(state: UiReducerState, event: UiReducerEvent): UiReducerState {
  const next = { ...state }

  switch (event.kind) {
    case 'intent_receipt':
      next.intentReceipt = event.data ? { ...event.data } : null
      next.clarification = null
      const intentReceiptEvent = normalizeEvent({ kind: 'intent_receipt', data: event.data }, state.runId, state.goalId)
      const intentReceiptId = intentReceiptEvent.id || `intent_receipt_${Date.now()}`
      if (!state.processedEventIds.has(intentReceiptId)) {
        next.processedEventIds = new Set(state.processedEventIds).add(intentReceiptId)
        next.events = [...state.events, intentReceiptEvent]
        next.lastEventAt = Date.now()
      }
      break
    case 'execution_preview':
      next.executionPreview = event.data ? { ...event.data } : null
      const previewEvent = normalizeEvent({ kind: 'execution_preview', data: event.data }, state.runId, state.goalId)
      const previewId = previewEvent.id || `execution_preview_${Date.now()}`
      if (!state.processedEventIds.has(previewId)) {
        next.processedEventIds = new Set(state.processedEventIds).add(previewId)
        next.events = [...state.events, previewEvent]
        next.lastEventAt = Date.now()
      }
      break
    case 'approval_required':
      next.approvalRequired = true
      next.intentEnvelope = (event.data?.intentEnvelope ?? state.intentEnvelope) ?? null
      const approvalEvent = normalizeEvent({ kind: 'approval_required', data: event.data }, state.runId, state.goalId)
      const approvalId = approvalEvent.id || `approval_required_${Date.now()}`
      if (!state.processedEventIds.has(approvalId)) {
        next.processedEventIds = new Set(state.processedEventIds).add(approvalId)
        next.events = [...state.events, approvalEvent]
        next.lastEventAt = Date.now()
      }
      break
    case 'user_input_requested':
      next.needsYou = event.data?.runId && event.data?.goalId
        ? {
            reason: event.data.reason ?? 'other',
            instructions: event.data.instructions ?? [],
            runId: event.data.runId,
            goalId: event.data.goalId,
            taskId: event.data.taskId,
          }
        : state.needsYou
      const needsYouEvent = normalizeEvent({ kind: 'user_input_requested', data: event.data }, state.runId, state.goalId)
      const needsYouId = needsYouEvent.id || `user_input_requested_${Date.now()}`
      if (!state.processedEventIds.has(needsYouId)) {
        next.processedEventIds = new Set(state.processedEventIds).add(needsYouId)
        next.events = [...state.events, needsYouEvent]
        next.lastEventAt = Date.now()
      }
      break
    case 'plan_mismatch':
      next.planMismatch = event.data ?? null
      next.events = [...state.events, normalizeEvent({ kind: 'plan_mismatch', data: (event.data ?? undefined) as Record<string, unknown> | undefined }, state.runId, state.goalId)]
      break
    case 'execution_resumed':
      next.needsYou = null
      next.events = [...state.events, normalizeEvent({ kind: 'execution_resumed' }, state.runId, state.goalId)]
      break
    case 'execution_completed':
      if (event.data?.runId && event.data?.goalId) {
        next.terminalSnapshot = {
          runId: event.data.runId,
          goalId: event.data.goalId,
          terminal: event.data.terminal ?? 'COMPLETE',
        }
      }
      next.events = [...state.events, normalizeEvent({ kind: 'execution_completed', data: event.data }, state.runId, state.goalId)]
      break
    case 'error':
      next.lastError = event.data?.message ? { message: event.data.message } : state.lastError
      next.events = [...state.events, normalizeEvent({ kind: 'error', data: event.data }, state.runId, state.goalId)]
      break
    case 'stream_status':
      next.streamStatus = event.data?.status ?? state.streamStatus
      break
    case 'append_events':
      if (event.data?.events?.length) {
        // RULE 4: Ignore duplicate eventIds (idempotent event processing)
        const newProcessedIds = new Set(state.processedEventIds)
        const newEvents = event.data.events
          .filter((e) => {
            const eventId = e.id || `${e.kind}_${e.created_at}_${e.runId}_${e.goalId}`
            if (newProcessedIds.has(eventId)) return false
            newProcessedIds.add(eventId)
            return true
          })
          .map((e) =>
            normalizeEvent(
              { kind: e.kind, data: e.data, message: e.message },
              e.runId ?? state.runId,
              e.goalId ?? state.goalId
            )
          )
        if (newEvents.length > 0) {
          next.processedEventIds = newProcessedIds
          next.events = [...state.events, ...newEvents]
          next.lastEventAt = Date.now()
          next.missedHeartbeats = 0 // Reset on new event
          // Reset connection state on new event
          if (next.connectionState !== 'normal') {
            next.connectionState = 'normal'
          }
        }
      }
      break
    case 'execution_paused':
      if (event.data?.alignmentFailed && event.data?.goalId && event.data?.runId) {
        next.planMismatch = {
          goalId: event.data.goalId,
          runId: event.data.runId,
          alignment: { aligned: false, suggestion: event.data.suggestion },
          intentText: event.data.intentText ?? '',
          options: (event.data.options ?? []).map((o: any) => ({ id: o.id, title: o.title, label: o.label, intentText: o.intentText ?? '' })),
        }
      }
      next.events = [...state.events, normalizeEvent({ kind: 'execution_paused', data: event.data as Record<string, unknown> }, state.runId, state.goalId)]
      break
    case 'set_last_event_id':
      next.lastEventId = event.data?.id ?? state.lastEventId
      break
    case 'set_goal_run':
      next.goalId = event.data?.goalId ?? state.goalId
      next.runId = event.data?.runId ?? state.runId
      if (event.data?.status != null) next.responsibilityStatus = event.data.status
      break
    case 'set_loading':
      next.loading = event.data?.loading ?? state.loading
      break
    case 'set_explain_open':
      next.explainOpen = event.data?.open ?? state.explainOpen
      break
    case 'set_approve_pending':
      next.approvePending = event.data?.pending ?? state.approvePending
      break
    case 'set_continue_pending':
      next.continuePending = event.data?.pending ?? state.continuePending
      break
    case 'stop_completed':
      next.needsYou = null
      next.planMismatch = null
      next.approvalRequired = false
      next.intentEnvelope = null
      next.clarification = null
      next.responsibilityStatus = 'paused'
      break
    case 'clear_approval':
      next.approvalRequired = false
      next.intentEnvelope = null
      break
    case 'action_selected':
      next.selectedAction = event.data?.selectedAction ?? null
      next.events = [...state.events, normalizeEvent({ kind: 'action_selected', data: event.data }, state.runId, state.goalId)]
      break
    case 'clarification_requested':
      next.clarification = event.data?.question != null
        ? { question: event.data.question, suggestedOptions: event.data.suggestedOptions ?? [] }
        : null
      next.events = [...state.events, normalizeEvent({ kind: 'clarification_requested', data: event.data }, state.runId, state.goalId)]
      break
    case 'suggestions_ready':
      next.events = [...state.events, normalizeEvent({ kind: 'suggestions_ready', data: event.data }, state.runId, state.goalId)]
      break
    case 'stream_heartbeat':
      next.lastHeartbeatAt = event.data?.timestamp ? new Date(event.data.timestamp).getTime() : Date.now()
      next.missedHeartbeats = 0
      // RULE 3: Expect next heartbeat in 2s
      next.lastHeartbeatExpectedAt = Date.now() + 2000
      // Reset connection state on heartbeat
      if (next.connectionState !== 'normal') {
        next.connectionState = 'normal'
      }
      break
    case 'set_submitted_at':
      next.submittedAt = event.data?.timestamp ?? null
      break
    case 'set_connection_state':
      next.connectionState = event.data?.state ?? state.connectionState
      break
    case 'set_missed_heartbeats':
      next.missedHeartbeats = event.data?.count ?? state.missedHeartbeats
      break
    default:
      break
  }

  return next
}

export function getInitialUiReducerState(): UiReducerState {
  return { 
    ...initialState,
    processedEventIds: new Set<string>(),
  }
}
