'use client'

import { useState, useEffect, useRef, useMemo } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Card } from '@/components/ui/card'
import { Sparkles, Send, Power, Loader2, CheckCircle2, Clock, AlertCircle, Info } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { cn } from '@/lib/utils/cn'
import { ExecutionDrawer } from './execution-drawer'
import { ChatMessage } from './chat-message'
import { AccountModal } from './account-modal'
import { ContextCapsule } from './context-capsule'
import { Badge } from '@/components/ui/badge'
import { ProofOverlay } from './proof-overlay'
import { LocalOperatorStatus } from './local-operator-status'
// PHASE 12: UI Components Integration
import { ExplainabilityDrawer } from './explainability-drawer'
import { ConfidenceDial } from './confidence-dial'
import { PanicConfirmModal } from './panic-confirm-modal'
import { UndoMitigationUI } from './undo-mitigation-ui'
import { MemoryCorrectionUI } from './memory-correction-ui'
import { OnboardingFlow } from './onboarding-flow'
// PHASE 4: Responsibility Header & Autonomy Selector
import { ResponsibilityHeader } from './responsibility-header'
import { ValueBanner } from '@/components/product/value-banner'
import { AutonomySelector, type AutonomyLevel } from './autonomy-selector'
// PHASE 6: Upgrade CTA and Share Card
import { UpgradeCTA } from './upgrade-cta'
import { ShareCard } from './share-card'
// PHASE 8: Accessibility & Polish
import { useAriaLabels, useKeyboardNavigation, SkipToMainContent } from './accessibility-enhancements'
import { RunReceipt, getTerminalStatusLabel, type RunReceiptTerminal } from './run-receipt'
import { ClarifyIntentPanel, type ClarificationOptionDisplay } from './clarify-intent-panel'
import type { TaskAlignmentResult } from '@/lib/executeos/task-alignment'
import { getActionSummary } from '@/lib/executeos/action-summary'
import { generateOperatorMessage, type OperatorMessage } from '@/lib/executeos/operator-messages'
import { redactForDiagnostics } from '@/lib/executeos/ui-event-tracing'
import { IntentReceiptBanner } from './intent-receipt-banner'
import { StateShell } from './state-shell'
import { useExecutionUI } from '@/lib/executeos/use-execution-ui'
import { ShareArtifactModal } from './share-artifact-modal'
import { AgentExpectationBanner, markFirstRunCompleted } from './agent-expectation-banner'
import { UsageWarningBanner } from './usage-warning-banner'
import { GracePeriodBanner } from './grace-period-banner'
import { PostActionReassurance } from '@/components/risk/post-action-reassurance'
import { ReferralTriggerBanner } from '@/components/distribution/referral-trigger-banner'
import { polishResponse } from '@/lib/copy-polish'
import { writeBugBashState } from '@/lib/executeos/bug-bash-state'
import { createIntentEnvelope } from '@/lib/executeos/intent-envelope'
import {
  getProgressMessageForEvent,
  getStallHint,
  STALL_HINT_AFTER_MS,
  STALL_EXPLAIN_AFTER_MS,
} from '@/lib/executeos/execution-feedback-messages'
import { getResponsibilityConfirmation, type ResponsibilityConfirmation } from '@/lib/executeos/responsibility-confirmation'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ChevronDown, Plus } from 'lucide-react'

interface ChatMessage {
  id: string
  type: 'user' | 'system' | 'confirmation' | 'progress' | 'receipt' | 'summary' | 'pause' | 'heartbeat'
  content: string
  timestamp: string
  data?: any
  goalId?: string
  runId?: string
}

interface ChatInterfaceProps {
  userId: string
  initialMessages?: ChatMessage[]
  user?: any
  plan?: any
  subscription?: any
  usage?: any
}

/** Proof share: copies link only; shows "Copied" for 2s. No auto-submit. */
function ProofShareCopy({ publicUrl }: { publicUrl: string }) {
  const [copied, setCopied] = useState(false)
  const handleCopy = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: 'OpenHeab proof', url: publicUrl })
        return
      }
    } catch {
      /* fallback to copy */
    }
    await navigator.clipboard.writeText(publicUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <div className="mt-3 flex items-center gap-2 p-2 rounded-lg bg-indigo-50 border border-indigo-100">
      <span className="text-xs font-medium text-indigo-800">Proof</span>
      <a
        href={publicUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="text-xs text-indigo-600 hover:underline truncate flex-1 min-w-0"
      >
        View proof
      </a>
      <Button
        variant="outline"
        size="sm"
        className="h-7 text-xs shrink-0"
        onClick={handleCopy}
      >
        {copied ? 'Copied' : 'Share link'}
      </Button>
    </div>
  )
}

export function ChatInterface({ userId, initialMessages = [], user, plan, subscription, usage }: ChatInterfaceProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const firstTask = searchParams.get('firstTask') === 'true'
  const debugMode = searchParams.get('debug') === '1' || (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_UI_DIAGNOSTICS === '1')
  
  // Threading state (selection only; current goal/run from hook)
  const [threads, setThreads] = useState<any[]>([])
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null)
  const [threadFilter, setThreadFilter] = useState<'all' | 'current' | 'needs_you' | 'completed'>('all')
  
  // Execution UI state is exclusively owned by useExecutionUI.
  // Do not route execution status through chat reducer state.
  const { uiModel, state: execState, actions: execActions, watchdog } = useExecutionUI({
    userId,
    sessionId: selectedThreadId ?? 'default',
  })
  
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages)
  const [input, setInput] = useState('')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerContent, setDrawerContent] = useState<any>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const chatContainerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)


  const [showOnboarding, setShowOnboarding] = useState(false)
  const [profileApplied, setProfileApplied] = useState(false)
  const [posBrief, setPosBrief] = useState<string | null>(null)
  const [posBriefOpen, setPosBriefOpen] = useState(false)
  const [shareModalOpen, setShareModalOpen] = useState(false)
  const [sharePayload, setSharePayload] = useState<{ goalId: string; runId: string; goalTitle?: string } | null>(null)
  const [panicModal, setPanicModal] = useState<{ isOpen: boolean; message: string; options?: any[] }>({ isOpen: false, message: '' })
  const [lastActionId, setLastActionId] = useState<string | null>(null)
  const [upgradeEvent, setUpgradeEvent] = useState<any>(null)
  const [currentPlan, setCurrentPlan] = useState<'FREE' | 'PRO' | 'ELITE'>('FREE')
  const [autonomyLevel, setAutonomyLevel] = useState<AutonomyLevel>('just_answer')
  const [streamingPlaceholder, setStreamingPlaceholder] = useState<string | null>(null)
  const [runningGoalsCount, setRunningGoalsCount] = useState(0)
  const executionGoalRunRef = useRef<{ goalId: string; runId: string | undefined } | null>(null)
  const submittedAtRef = useRef<number | null>(null)
  const executionStreamConnectedAtRef = useRef<number | null>(null)
  const executionStreamReceivedEventRef = useRef<boolean>(false)
  const lastExecutionEventTimeRef = useRef<number>(0)
  const lastStallHintRef = useRef<{ content: string; at: number } | null>(null)
  const lastProgressMessageRef = useRef<{ content: string; at: number } | null>(null)
  /** Master Prompt §3: chip click runs instantly; submit uses this when set so state has time to update. */
  const pendingChipSubmitRef = useRef<string | null>(null)
  const [showDebugPanel, setShowDebugPanel] = useState(false)
  const [lastIntentDiff, setLastIntentDiff] = useState<{ youAsked: string; understood: string; plan: string } | null>(null)
  const [executionMode, setExecutionMode] = useState<'assist' | 'execute'>('execute')
  const lastSentEnvelopeRef = useRef<{ userText: string; source: string; clientActionId: string; [k: string]: unknown } | null>(null)

  const currentResponsibility = (execState.goalId || execState.runId) ? { title: '', status: 'executing' as const, goalId: execState.goalId ?? undefined, runId: execState.runId ?? undefined } : null

  const [goalTitleByRunId, setGoalTitleByRunId] = useState<Record<string, string>>({})

  // Run receipt: terminal run snapshot per goal (for Completion Receipt panel)
  const [terminalRunSnapshotsByGoalId, setTerminalRunSnapshotsByGoalId] = useState<Record<string, {
    runId: string
    goalId: string
    terminal: RunReceiptTerminal
    goalTitle?: string | null
    startedAt?: string | null
    finishedAt?: string | null
    currentStrategy?: string | null
    proofAnchorCount?: number | null
    sideEffectCount?: number | null
    verificationInstructions?: string | null
    needsYouInstruction?: string | null
    responsibilityConfirmation?: ResponsibilityConfirmation | null
  }>>({})

  const currentGoalId = execState.goalId ?? selectedThreadId ?? undefined

  // Scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // Profile applied + POS Brief when firstTask=true
  useEffect(() => {
    if (!firstTask) return
    setProfileApplied(true)
    setTimeout(() => setProfileApplied(false), 4000)
    fetch('/api/profile/bootstrap')
      .then((r) => r.ok ? r.json() : null)
      .then((d) => d?.profile?.pos_brief && setPosBrief(d.profile.pos_brief))
      .catch(() => {})
  }, [firstTask])

  // Watchdog logic is now handled by useExecutionUI hook
  // No ad-hoc timers needed here

  // After first successful completion, hide expectation banner forever
  useEffect(() => {
    if (uiModel.status === 'COMPLETED') markFirstRunCompleted()
  }, [uiModel.status])

  // Bug Bash: persist context for /dev/bug-bash
  useEffect(() => {
    writeBugBashState({
      threadId: selectedThreadId ?? undefined,
      goalId: currentResponsibility?.goalId,
      runId: currentResponsibility?.runId,
      selectedMode: autonomyLevel,
      lastEventId: execState.lastEventId ?? undefined,
      visibleGoal: currentResponsibility?.goalId,
    })
  }, [selectedThreadId, currentResponsibility?.goalId, currentResponsibility?.runId, autonomyLevel, execState.lastEventId])

  // PHASE 9: Check if user needs onboarding
  useEffect(() => {
    async function checkOnboarding() {
      try {
        // Use API route to avoid server/client boundary issues
        const response = await fetch('/api/onboarding/golden-task')
        if (response.ok) {
          const data = await response.json()
          if (data.task) {
            setShowOnboarding(true)
          }
        }
      } catch (error) {
        console.warn('Failed to check onboarding:', error)
      }
    }
    checkOnboarding()
  }, [userId])

  // Execution mode preference (Assist me / Execute for me). Persisted in Supabase.
  useEffect(() => {
    let cancelled = false
    fetch('/api/user/execution-mode')
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        if (!cancelled && data?.execution_mode === 'assist') setExecutionMode('assist')
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [userId])

  // PHASE 5: Adaptive polling with backoff
  useEffect(() => {
    let activeGoalIds: string[] = []
    let lastPollTime = Date.now()
    // CHAT UI ONLY (NOT EXECUTION) - Deduplication for chat message display
    const processedChatEventIds = new Set<string>()
    let lastMeaningfulUpdate = Date.now()
    let pollInterval = 1000 // Start with 1s
    let consecutiveErrors = 0
    let isActiveExecution = false
    let executionStartTime = 0
    let lastETag: string | null = null
    
    const fetchActiveGoals = async () => {
      try {
        const response = await fetch('/api/goals?status=running,pending')
        if (response.ok) {
          const data = await response.json()
          activeGoalIds = (data.goals || []).map((g: any) => g.id)
          
          // PHASE 5: Check if actively executing
          const hasRunningGoals = activeGoalIds.length > 0
          if (hasRunningGoals && !isActiveExecution) {
            isActiveExecution = true
            executionStartTime = Date.now()
            pollInterval = 1000 // 1s while actively executing
          } else if (!hasRunningGoals && isActiveExecution) {
            isActiveExecution = false
            pollInterval = 30000 // 30s when idle
          }
          
          consecutiveErrors = 0 // Reset error count on success
        }
      } catch (error) {
        console.error('Failed to fetch active goals:', error)
        consecutiveErrors++
        // PHASE 5: Backoff on errors
        pollInterval = Math.min(pollInterval * 2, 30000) // Max 30s
      }
    }

    fetchActiveGoals()

    // PHASE 5: Adaptive polling
    const poll = async () => {
      await fetchActiveGoals()
      
      // PHASE 5: Adjust interval based on execution state
      const timeSinceExecutionStart = Date.now() - executionStartTime
      if (isActiveExecution) {
        if (timeSinceExecutionStart < 15000) {
          pollInterval = 1000 // 1s for first 15s
        } else if (timeSinceExecutionStart < 75000) {
          pollInterval = 3000 // 3s for next 60s
        } else {
          pollInterval = 10000 // 10s when monitoring
        }
      } else {
        pollInterval = 30000 // 30s when background monitoring
      }
      
      // Check for blocked messages and calculate idle time
      let hasBlockedMessage = false
      let lastMeaningfulUpdate = 0
      setMessages(prev => {
        hasBlockedMessage = prev.some(m => m.type === 'pause')
        // Find last meaningful update (not heartbeat or system)
        const meaningfulMessages = prev.filter(m => 
          m.type !== 'heartbeat' && m.type !== 'system'
        )
        if (meaningfulMessages.length > 0) {
          lastMeaningfulUpdate = new Date(meaningfulMessages[meaningfulMessages.length - 1].timestamp).getTime()
        }
        return prev
      })

      // Automatic explanation if idle > 10 minutes (and no blocked message)
      const now = Date.now()
      const idleTime = lastMeaningfulUpdate > 0 ? now - lastMeaningfulUpdate : 0
      const tenMinutes = 10 * 60 * 1000
      
      if (!hasBlockedMessage && idleTime > tenMinutes) {
        setMessages(prev => {
          const lastIdleMessage = prev.find(m => m.content?.includes('I\'m still here'))
          if (!lastIdleMessage || (now - new Date(lastIdleMessage.timestamp).getTime()) > tenMinutes) {
            const idleMsg: ChatMessage = {
              id: `idle_${now}`,
              type: 'heartbeat',
              content: 'What responsibility do you want to assign?',
              timestamp: new Date(now).toISOString(),
            }
            // Avoid duplicates
            if (!prev.some(m => m.id === idleMsg.id)) {
              return [...prev, idleMsg].slice(-100)
            }
          }
          return prev
        })
      }
      
      if (activeGoalIds.length === 0) {
        // No active goals - no additional monitoring needed (idle message handles it)
        return
      }

      // Poll events for all active goals
      for (const goalId of activeGoalIds) {
        try {
          // Get last message timestamp for this goal using functional update
          let since = new Date(lastPollTime - 10000).toISOString()
          setMessages(prev => {
            const lastMessageForGoal = prev.filter(m => m.goalId === goalId).pop()
            if (lastMessageForGoal?.timestamp) {
              since = lastMessageForGoal.timestamp
            }
            return prev
          })
          
          // PHASE 5: Use ETag for conditional requests
          const headers: HeadersInit = {}
          // Note: ETag handling would be added here if we track it per goal
          
          const response = await fetch(`/api/goals/${goalId}/events?since=${since}`, {
            headers,
          })
          
          // PHASE 5: Handle 304 Not Modified
          if (response.status === 304) {
            continue // No changes, skip processing
          }
          if (response.ok) {
            const data = await response.json()
            if (data.events && data.events.length > 0) {
              // Convert events to chat messages
              for (const event of data.events) {
                const eventId = event.id || `${goalId}_${event.ts}`
                if (processedChatEventIds.has(eventId)) continue
                processedChatEventIds.add(eventId)
                // Events from polling endpoint - convert to chat messages only
                // Execution state managed by hook via execution stream
                // These are historical events for display purposes
                const chatMsg = convertEventToChatMessage(event, goalId)
                if (chatMsg) {
                  // Update last meaningful update time
                  if (chatMsg.type !== 'heartbeat') {
                    lastMeaningfulUpdate = Date.now()
                  }
                  addMessage(chatMsg)
                  if (chatMsg.data?.terminal && chatMsg.data.runId) {
                    const conf = chatMsg.data?.responsibilityConfirmation as ResponsibilityConfirmation | undefined
                    setTerminalRunSnapshotsByGoalId(prev => ({
                      ...prev,
                      [goalId]: {
                        ...prev[goalId],
                        runId: chatMsg.data.runId,
                        goalId,
                        terminal: chatMsg.data.terminal as RunReceiptTerminal,
                        responsibilityConfirmation: conf ?? undefined,
                      },
                    }))
                    if (conf?.handled && conf.summaryShort && userId) {
                      fetch('/api/responsibility/summary', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          goalId,
                          runId: chatMsg.data.runId,
                          summaryShort: conf.summaryShort,
                        }),
                      }).catch(() => {})
                    }
                  }
                  
                  // PHASE 6: EXECUTION GOVERNOR UX ENFORCEMENT
                  // Only open execution drawer when Governor allows execution OR requires approval
                  const intentMode = event.data?.intentMode || event.data?.routerOutput?.mode
                  const governorDecision = event.data?.governorDecision
                  
                  // CRITICAL: Never open drawer for THINK/PREPARE modes
                  if (intentMode === 'THINK' || intentMode === 'PREPARE') {
                    // Do not open drawer, just show message in chat
                    // Content requests must NEVER show execution UI
                    return
                  }
                  
                  // PHASE 6: Check Governor evaluation before opening drawer
                  // Drawer opens ONLY when:
                  // 1. Governor allows execution (allowExecution=true) OR
                  // 2. Governor requires approval (needsApproval=true) OR
                  // 3. Integration/upgrade required (these bypass Governor but still need user action)
                  const shouldOpenDrawer = 
                    (event.kind === 'assisted_execute_ready' || 
                     event.kind === 'execution_paused' || 
                     event.kind === 'integration_required' ||
                     event.kind === 'upgrade_required') &&
                    // If Governor evaluated, respect its decision
                    (governorDecision 
                      ? (governorDecision.allowExecution === true || governorDecision.needsApproval === true)
                      : // If no Governor decision (legacy events), only open for explicit approval/block events
                        (event.kind === 'assisted_execute_ready' || event.kind === 'execution_paused' || event.kind === 'integration_required' || event.kind === 'upgrade_required'))
                  
                  if (shouldOpenDrawer) {
                    setDrawerContent({
                      type: event.kind,
                      event,
                      goalId,
                    })
                    setDrawerOpen(true)
                  }
                  // For THINK/PREPARE modes, events are shown in chat only (no drawer)
                }
              }
            }
          }
        } catch (error) {
          console.error(`Failed to poll events for goal ${goalId}:`, error)
        }
      }
      
      lastPollTime = Date.now()
      
      // PHASE 5: Schedule next poll with adaptive interval
      setTimeout(poll, pollInterval)
    }
    
    // PHASE 5: Start polling with adaptive interval
    const timeoutId = setTimeout(poll, pollInterval)

    return () => {
      clearTimeout(timeoutId)
    }
  }, [userId]) // Only depend on userId

  const addMessage = (message: ChatMessage) => {
    setMessages(prev => {
      // Avoid duplicates
      if (prev.some(m => m.id === message.id)) {
        return prev
      }
      // Keep last 100 messages
      return [...prev, message].slice(-100)
    })
  }

  // Execution stream connection is now handled by useExecutionUI hook
  // Use execActions.connectToExecutionStream() instead

  // CHAT UI ONLY (NOT EXECUTION) - Stall guard for chat messages only
  // Execution state watchdogs are in useExecutionUI hook
  useEffect(() => {
    const t = setInterval(() => {
      const cur = executionGoalRunRef.current
      if (!cur) return
      const now = Date.now()
      const quietMs = now - lastExecutionEventTimeRef.current
      if (quietMs < STALL_HINT_AFTER_MS) return
      const hint = getStallHint(quietMs, undefined)
      if (!hint) return
      const last = lastStallHintRef.current
      if (last && last.content === hint && now - last.at < 6000) return
      lastStallHintRef.current = { content: hint, at: now }
      addMessage({
        id: `stall_${now}`,
        type: 'progress',
        content: hint,
        timestamp: new Date(now).toISOString(),
        goalId: cur.goalId,
      })
    }, 1000)
    return () => clearInterval(t)
  }, [addMessage])

  const convertEventToChatMessage = (event: any, goalId: string): ChatMessage | null => {
    // RULE 2: Use operator message generator for professional explanations
    const goal = threads.find((t: any) => t.id === goalId) || { id: goalId }
    // RULE 7: Detect silent mode (monitor-triggered)
    const isMonitorTriggered = event.data?.monitorTriggered === true || event.data?.source === 'monitor'
    const operatorMsg = generateOperatorMessage({
      event,
      goal,
      runId: event.run_id || event.data?.runId || executionGoalRunRef.current?.runId,
      domain: event.data?.domain,
      actionType: event.data?.actionType,
      silentMode: isMonitorTriggered,
      monitorTriggered: isMonitorTriggered,
    })

    // If operator message generated, use it; otherwise fall back to legacy conversion
    if (operatorMsg) {
      const mode = event.data?.intentMode || event.data?.routerOutput?.mode || undefined
      const timestamp = event.ts || new Date(operatorMsg.createdAt).toISOString()
      
      // Map operator stage to chat message type
      let type: ChatMessage['type'] = 'progress'
      if (operatorMsg.stage === 'completed') type = 'receipt'
      else if (operatorMsg.stage === 'blocked' || operatorMsg.stage === 'failed') type = 'pause'
      else if (operatorMsg.stage === 'planning') type = 'confirmation'
      
      return {
        id: operatorMsg.id,
        type,
        content: operatorMsg.summary + (operatorMsg.detail ? `\n\n${operatorMsg.detail}` : ''),
        timestamp,
        goalId: operatorMsg.goalId || goalId,
        runId: operatorMsg.runId,
        data: {
          ...event.data,
          mode,
          operatorMessage: operatorMsg, // Store full operator message for rendering
          confidence: operatorMsg.confidence,
          timeExpectation: operatorMsg.timeExpectation,
          blockedGuidance: operatorMsg.blockedGuidance,
          completionReport: operatorMsg.completionReport,
        },
      }
    }

    // Fallback to legacy conversion for events without operator messages
    const mode = event.data?.intentMode || event.data?.routerOutput?.mode || undefined
    const timestamp = event.ts || new Date().toISOString()
    
    switch (event.kind) {
      case 'intent_received': {
        return {
          id: `event_${event.id || Date.now()}`,
          type: 'confirmation',
          content: 'Handling it.',
          timestamp,
          goalId,
          data: event.data,
        }
      }
      case 'plan_step_started': {
        const content = getProgressMessageForEvent(event)
        return {
          id: `event_${event.id || Date.now()}`,
          type: 'progress',
          content,
          timestamp,
          goalId,
          data: { ...event.data, mode },
        }
      }
      case 'info': {
        const content = getProgressMessageForEvent(event)
        if (!content) return null
        return {
          id: `event_${event.id || Date.now()}`,
          type: 'progress',
          content,
          timestamp,
          goalId,
          data: { ...event.data, mode },
        }
      }
      case 'plan_generated':
        return {
          id: `event_${event.id || Date.now()}`,
          type: 'progress',
          content: 'Handling it.',
          timestamp,
          goalId,
          data: {
            ...event.data,
            mode, // PHASE 6: Include mode for UI label
          },
        }

      case 'execution_preview':
        return {
          id: `event_${event.id || Date.now()}`,
          type: 'progress',
          content: getProgressMessageForEvent(event),
          timestamp,
          goalId,
          data: { ...event.data, mode },
        }
      
      case 'plan_step_completed':
        return {
          id: `event_${event.id || Date.now()}`,
          type: 'progress',
          content: getProgressMessageForEvent(event),
          timestamp,
          goalId,
          data: { ...event.data, mode },
        }
      
      case 'plan_mismatch':
        return {
          id: `event_${event.id || Date.now()}`,
          type: 'pause',
          content: event.message || event.data?.suggestion || 'Plan does not match your request. Pick an option below.',
          timestamp,
          goalId,
          data: { ...event.data, mode, planMismatch: true },
        }
      case 'execution_paused': {
        const instruction = event.data?.userActionRequired || event.message || 'Complete the step, then click Continue.'
        return {
          id: `event_${event.id || Date.now()}`,
          type: 'pause',
          content: `Waiting on you: ${instruction}`,
          timestamp,
          goalId,
          data: {
            ...event.data,
            mode, // PHASE 6: Include mode for UI label
          },
        }
      }
      case 'assisted_execute_ready': {
        const approvalInstruction = event.message || event.data?.userActionRequired || 'Approve the step to continue.'
        return {
          id: `event_${event.id || Date.now()}`,
          type: 'pause',
          content: `Waiting on you: ${approvalInstruction}`,
          timestamp,
          goalId,
          data: {
            ...event.data,
            mode,
          },
        }
      }
      case 'deliverable_created':
        return {
          id: `event_${event.id || Date.now()}`,
          type: 'receipt',
          content: `Created: ${event.data?.title || event.message}`,
          timestamp,
          goalId,
          data: {
            ...event.data,
            mode, // PHASE 6: Include mode for UI label
          },
        }
      
      case 'execution_completed': {
        const conf = getResponsibilityConfirmation(event)
        const runIdFromEvent = event.run_id ?? event.data?.runId
        const content = conf.handled
          ? `${conf.headline}\n\n${conf.confirmation}\n\nProof: ${conf.proofSection}\n\nNext step: ${conf.nextStep}`
          : `${conf.headline}\n\n${conf.confirmation}`
        return {
          id: `event_${event.id || Date.now()}`,
          type: 'receipt',
          content,
          timestamp,
          goalId,
          data: {
            ...event.data,
            mode,
            terminal: event.data?.terminal,
            runId: runIdFromEvent,
            responsibilityConfirmation: conf,
            proofSection: conf.proofSection,
          },
        }
      }
      
      case 'result':
        // Convert result events to receipts when appropriate
        const message = event.message || ''
        if (message.includes('sent') || message.includes('received') || message.includes('booked') || message.includes('Email sent')) {
          return {
            id: `event_${event.id || Date.now()}`,
            type: 'receipt',
            content: message,
            timestamp,
            goalId,
            data: {
              ...event.data,
              mode, // PHASE 6: Include mode for UI label
            },
          }
        }
        // Otherwise show as progress
        return {
          id: `event_${event.id || Date.now()}`,
          type: 'progress',
          content: message,
          timestamp,
          goalId,
          data: {
            ...event.data,
            mode, // PHASE 6: Include mode for UI label
          },
        }
      
      case 'user_input_requested':
        // Show clarification question with options
        return {
          id: `event_${event.id || Date.now()}`,
          type: 'pause',
          content: event.message || event.data?.clarificationQuestion || 'I need your input to continue.',
          timestamp,
          goalId,
          data: {
            ...event.data,
            clarificationOptions: event.data?.clarificationOptions || [],
            mode, // PHASE 6: Include mode for UI label
          },
        }
      
      default:
        // Only show important events
        if (['error', 'warning', 'upgrade_required'].includes(event.kind)) {
          return {
            id: `event_${event.id || Date.now()}`,
            type: 'system',
            content: event.kind === 'error' ? 'Couldn\'t complete this.' : event.message,
            timestamp,
            goalId,
            data: {
              ...event.data,
              mode, // PHASE 6: Include mode for UI label
            },
          }
        }
        return null
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const textToSubmit = (pendingChipSubmitRef.current ?? input).trim()
    if (pendingChipSubmitRef.current) pendingChipSubmitRef.current = null
    if (!textToSubmit || execState.submitLock.locked) return

    const userMessage = textToSubmit
    const cmd = userMessage.toLowerCase().trim()

    // Command bar (Phase 9): /stop, /resume, /share, /memory
    if (cmd === '/stop') {
      await handleStopAll()
      setInput('')
      return
    }
    if (cmd === '/resume' && execState.runId) {
      try {
        const res = await fetch('/api/execution/resume', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': `resume-${execState.runId}` },
          body: JSON.stringify({ runId: execState.runId }),
        })
        const data = await res.json().catch(() => ({}))
        addMessage({
          id: `cmd_${Date.now()}`,
          type: data.ok ? 'confirmation' : 'system',
          content: data.ok ? 'Resumed.' : (data.error || 'Could not resume.'),
          timestamp: new Date().toISOString(),
        })
      } catch (err: any) {
        addMessage({ id: `cmd_${Date.now()}`, type: 'system', content: err?.message || 'Resume failed.', timestamp: new Date().toISOString() })
      }
      setInput('')
      return
    }
    if (cmd === '/share' && currentResponsibility?.goalId) {
      router.push(`/goals/${currentResponsibility.goalId}/share`)
      setInput('')
      return
    }
    if (cmd === '/memory') {
      setInput('remember: ')
      return
    }

    // Check for "remember:" command
    if (userMessage.toLowerCase().startsWith('remember:')) {
      const memoryText = userMessage.substring(9).trim()
      if (memoryText) {
        try {
          const response = await fetch('/api/memory', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: memoryText }),
          })
          
          if (response.ok) {
            addMessage({
              id: `memory_${Date.now()}`,
              type: 'confirmation',
              content: `Remembered: ${memoryText}`,
              timestamp: new Date().toISOString(),
            })
          } else {
            const error = await response.json()
            addMessage({
              id: `error_memory_${Date.now()}`,
              type: 'system',
              content: `I couldn't save that. ${error.message || 'Please try again.'}`,
              timestamp: new Date().toISOString(),
            })
          }
        } catch (error: any) {
          addMessage({
            id: `error_memory_${Date.now()}`,
            type: 'system',
              content: `I couldn't save that. ${error.message || 'Please try again.'}`,
            timestamp: new Date().toISOString(),
          })
        }
      }
      setInput('')
      return
    }
    
    setInput('')
    setLastIntentDiff(null)

    addMessage({
      id: `user_${Date.now()}`,
      type: 'user',
      content: userMessage,
      timestamp: new Date().toISOString(),
    })
    
    // Use hardened submission pipeline
    await execActions.submitIntent(userMessage, {
      source: 'chat_input',
      threadId: selectedThreadId ?? undefined,
      goalId: currentResponsibility?.goalId,
      runId: currentResponsibility?.runId,
    })

    // Create status message for streaming updates
    const statusMessageId = `status_${Date.now()}`
    let streamingContent = ''
    let currentGoalId: string | undefined
    let currentRunId: string | undefined
    let executionStreamController: AbortController | null = null

    try {
      // Step 1: Wrap every submission in IntentEnvelope
      const intentEnvelope = createIntentEnvelope({
        userText: userMessage,
        source: 'chat_input',
        threadId: selectedThreadId ?? undefined,
        goalId: currentResponsibility?.goalId,
        runId: currentResponsibility?.runId,
        uiContext: { visibleThread: selectedThreadId ?? undefined, visibleGoal: currentResponsibility?.goalId },
        autopilotMode: autonomyLevel,
      })
      lastSentEnvelopeRef.current = intentEnvelope as unknown as { userText: string; source: string; clientActionId: string; [k: string]: unknown }
      // Approval state managed by hook
      const response = await fetch('/api/conversation/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: userMessage, intentEnvelope }),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.message || 'Failed to process')
      }

      const reader = response.body?.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let currentMode: 'THINK' | 'PREPARE' | 'EXECUTE' | undefined

      if (reader) {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break

          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split('\n\n')
          buffer = lines.pop() || ''

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              try {
                const data = JSON.parse(line.substring(6))

                if (data.type === 'intent_receipt') {
                  // Intent receipt handled by hook via submitIntent
                } else if (data.type === 'action_selected' && data.payload) {
                  // Action selected is UI-only, no hook state needed
                } else if (data.type === 'status') {
                  // Update or create status message
                  setMessages(prev => {
                    const existing = prev.find(m => m.id === statusMessageId)
                    if (existing) {
                      return prev.map(msg =>
                        msg.id === statusMessageId
                          ? { ...msg, content: data.message }
                          : msg
                      )
                    } else {
                      return [...prev, {
                        id: statusMessageId,
                        type: 'progress',
                        content: data.message,
                        timestamp: new Date().toISOString(),
                      }]
                    }
                  })
                } else if (data.type === 'plan_preview' && Array.isArray(data.steps)) {
                  const previewText = data.steps.map((s: string, i: number) => `${i + 1}. ${s}`).join('\n')
                  setMessages(prev => {
                    const existing = prev.find(m => m.id === statusMessageId)
                    if (existing) {
                      return prev.map(msg =>
                        msg.id === statusMessageId ? { ...msg, content: previewText, type: 'progress' } : msg
                      )
                    }
                    return [...prev, {
                      id: statusMessageId,
                      type: 'progress',
                      content: previewText,
                      timestamp: new Date().toISOString(),
                    }]
                  })
                } else if (data.type === 'first_draft' && data.draft) {
                  streamingContent = typeof data.draft === 'string' ? data.draft : ''
                  setMessages(prev => {
                    const existing = prev.find(m => m.id === statusMessageId)
                    if (existing) {
                      return prev.map(msg =>
                        msg.id === statusMessageId ? { ...msg, content: streamingContent, type: 'system' } : msg
                      )
                    }
                    return [...prev, {
                      id: statusMessageId,
                      type: 'system',
                      content: streamingContent,
                      timestamp: new Date().toISOString(),
                    }]
                  })
                } else if (data.type === 'content_chunk') {
                  // Stream content chunks for THINK mode
                  streamingContent += data.chunk
                  setMessages(prev => {
                    const existing = prev.find(m => m.id === statusMessageId)
                    if (existing) {
                      return prev.map(msg =>
                        msg.id === statusMessageId
                          ? { ...msg, content: streamingContent, type: 'system' }
                          : msg
                      )
                    } else {
                      return [...prev, {
                        id: statusMessageId,
                        type: 'system',
                        content: streamingContent,
                        timestamp: new Date().toISOString(),
                      }]
                    }
                  })
                } else if (data.type === 'plan_step') {
                  // Stream plan steps for PREPARE mode
                  setMessages(prev => {
                    const existing = prev.find(m => m.id === statusMessageId)
                    const stepText = `${data.stepIndex + 1}/${data.totalSteps}. ${data.step.description}`
                    if (existing) {
                      const currentContent = existing.content || ''
                      const newContent = currentContent.includes(stepText)
                        ? currentContent
                        : currentContent + (currentContent ? '\n' : '') + stepText
                      return prev.map(msg =>
                        msg.id === statusMessageId
                          ? { ...msg, content: newContent, type: 'progress' }
                          : msg
                      )
                    } else {
                      return [...prev, {
                        id: statusMessageId,
                        type: 'progress',
                        content: stepText,
                        timestamp: new Date().toISOString(),
                      }]
                    }
                  })
                } else if (data.type === 'plan_complete' || data.type === 'plan') {
                  // Complete plan for PREPARE mode
                  currentMode = data.mode || 'PREPARE'
                  const plan = data.plan || data
                  const planText = plan.steps
                    ?.map((step: any, idx: number) => `${idx + 1}. ${step.description || step.title || step}`)
                    .join('\n') || 'Plan generated'
                  
                  setMessages(prev => prev.map(msg =>
                    msg.id === statusMessageId
                      ? {
                          ...msg,
                          content: planText,
                          type: 'progress',
                          data: { plan, mode: currentMode },
                        }
                      : msg
                  ))
                } else if (data.type === 'execution_plan' || data.type === 'execution_started') {
                  // Execution plan for EXECUTE mode — never connect without goalId (reliability)
                  // Assist mode: approval_required, no goalId yet; show plan + Approve panel
                  currentMode = 'EXECUTE'
                  setLastIntentDiff({
                    youAsked: userMessage,
                    understood: 'EXECUTE',
                    plan: data.assistPlanOnly ? 'Approve to execute.' : 'Executing now…',
                  })
                  const plan = data.plan
                  const planText = plan?.steps
                    ?.map((step: any, idx: number) => `${idx + 1}. ${step.description || step.title || step}`)
                    .join('\n') || (data.assistPlanOnly ? 'Approve to execute this plan.' : 'Execution plan created')

                  if (data.assistPlanOnly || data.approvalRequired) {
                    // Approval required handled by hook via execution stream events
                    setMessages(prev => prev.map(msg =>
                      msg.id === statusMessageId
                        ? {
                            ...msg,
                            content: planText,
                            type: 'progress',
                            data: { plan, mode: currentMode, assistPlanOnly: true, approvalRequired: true },
                          }
                        : msg
                    ))
                    // Loading state managed by hook
                  } else if (!data.goalId) {
                    setMessages(prev => prev.map(msg =>
                      msg.id === statusMessageId
                        ? { ...msg, content: 'Execution failed to start.', type: 'system' }
                        : msg
                    ))
                    console.error('[ExecuteOS] execution_started missing goalId', { data, statusMessageId })
                  } else {
                    if (data.runId && userMessage) {
                      setGoalTitleByRunId(prev => ({ ...prev, [data.runId]: userMessage }))
                    }
                    setMessages(prev => prev.map(msg =>
                      msg.id === statusMessageId
                        ? {
                            ...msg,
                            content: planText,
                            type: 'progress',
                            data: { plan, mode: currentMode, goalId: data.goalId, runId: data.runId },
                          }
                        : msg
                    ))
                    currentGoalId = data.goalId
                    currentRunId = data.runId
                    setSelectedThreadId(data.goalId)
                    executionGoalRunRef.current = { goalId: data.goalId, runId: data.runId || currentRunId }
                    // Connect execution stream through hook (store controller for cleanup in finally)
                    const ctrl = new AbortController()
                    executionStreamController = ctrl
                    execActions.connectToExecutionStream(data.goalId, data.runId || currentRunId, ctrl.signal, execState.lastEventId)
                  }
                } else if (data.type === 'approval_required') {
                  // Approval required handled by hook via execution stream events
                  // Loading state managed by hook
                } else if (data.type === 'complete') {
                  // Stream complete
                  currentMode = data.mode
                  setLastIntentDiff({
                    youAsked: userMessage,
                    understood: data.mode || data.routerOutput?.mode || 'THINK',
                    plan: streamingContent ? 'Done.' : (data.routerOutput?.domain ? `${data.routerOutput.domain}` : 'Done.'),
                  })
                  if (streamingContent) {
                    setMessages(prev => prev.map(msg =>
                      msg.id === statusMessageId
                        ? { 
                            ...msg, 
                            content: streamingContent, 
                            type: 'system',
                            memorySurfaces: data.memorySurfaces, // PHASE C3: Include memory surfaces
                          }
                        : msg
                    ))
                  }
                  // Loading state managed by hook
                } else if (data.type === 'clarification') {
                  // Clarification needed: show question + chips (set input only)
                  setMessages(prev => prev.map(msg =>
                    msg.id === statusMessageId
                      ? {
                          ...msg,
                          content: data.question,
                          type: 'pause',
                          data: {
                            clarificationQuestion: data.question,
                            clarificationOptions: data.options,
                          },
                        }
                      : msg
                  ))
                  // Clarification handled by hook via execution stream events
                  // Loading state managed by hook
                } else if (data.type === 'error') {
                  setMessages(prev => prev.map(msg =>
                    msg.id === statusMessageId
                      ? { ...msg, content: `Sorry, ${data.message}. Please try again.`, type: 'system' }
                      : msg
                  ))
                  // Loading state managed by hook
                }
              } catch (parseError) {
                console.warn('Failed to parse SSE data:', parseError, line)
              }
            }
          }
        }
      }
    } catch (err: any) {
      addMessage({
        id: `error_${Date.now()}`,
        type: 'system',
        content: `I can't handle this yet. ${err.message || 'Please rephrase or try again.'}`,
        timestamp: new Date().toISOString(),
      })
      // Loading state managed by hook
    } finally {
      // Cleanup execution stream on error
      if (executionStreamController) {
        executionStreamController.abort()
      }
    }
  }

  // PHASE 4: Handle stop all (unified handler)
  const handleStopAll = async () => {
    try {
      const response = await fetch('/api/goals/stop-all', {
        method: 'POST',
      })

      if (response.ok) {
        const data = await response.json()
        execActions.stop()
        addMessage({
          id: `stop_${Date.now()}`,
          type: 'system',
          content: `Stopped. ${data.stopped || 0} goal${data.stopped !== 1 ? 's' : ''} paused.`,
          timestamp: new Date().toISOString(),
        })
      } else {
        const error = await response.json()
        throw new Error(error.message || 'Failed to stop')
      }
    } catch (error: any) {
      addMessage({
        id: `error_${Date.now()}`,
        type: 'system',
          content: `Couldn't stop: ${error.message}`,
        timestamp: new Date().toISOString(),
      })
    }
  }

  // PHASE 4: Handle show proof
  const handleShowProof = (goalId?: string, runId?: string) => {
    if (goalId) {
      router.push(`/goals/${goalId}/proof`)
    }
  }

  // RULE 7: RESUME GUARANTEE - Fetch run state on page refresh
  useEffect(() => {
    const resumeActiveRun = async () => {
      try {
        // Fetch active goals
        const goalsRes = await fetch('/api/goals?status=running,pending')
        if (!goalsRes.ok) return
        const goalsData = await goalsRes.json()
        const activeGoals = goalsData.goals || []
        
        if (activeGoals.length === 0) return
        
        // Get the most recent active goal
        const activeGoal = activeGoals.sort((a: any, b: any) => 
          new Date(b.updated_at || b.created_at).getTime() - new Date(a.updated_at || a.created_at).getTime()
        )[0]
        
        if (!activeGoal?.id) return
        
        // Fetch events for this goal to reconstruct state
        const eventsRes = await fetch(`/api/goals/${activeGoal.id}/events`)
        if (!eventsRes.ok) return
        const eventsData = await eventsRes.json()
        const events = eventsData.events || []
        
        if (events.length === 0) return
        
        // Find the latest runId from events
        const latestRunEvent = events.find((e: any) => e.run_id || e.data_json?.runId)
        const runId = latestRunEvent?.run_id || latestRunEvent?.data_json?.runId || activeGoal.id
        
        // Reconstruct state from events
        const lastEvent = events[0]
        setSelectedThreadId(activeGoal.id)
        executionGoalRunRef.current = { goalId: activeGoal.id, runId }
        // State managed by hook - events will be ingested when stream connects
        
        // Events will be ingested through hook's connectToExecutionStream
        // Reconnect to execution stream - hook will ingest events and restore state
        if (activeGoal.status === 'running') {
          execActions.connectToExecutionStream(activeGoal.id, runId, new AbortController().signal, lastEvent?.id ?? null)
        }
      } catch (error) {
        console.warn('Failed to resume active run on page load:', error)
      }
    }
    
    resumeActiveRun()
  }, []) // Run once on mount

  // Load onboarding message and daily summary on mount
  useEffect(() => {
    const loadOnboardingAndSummary = async () => {
      try {
        // Check day-2 return for telemetry (silent, doesn't block)
        try {
          await fetch('/api/beta/check-day2', { method: 'POST' })
        } catch (e) {
          // Ignore errors - telemetry shouldn't block UI
        }

        // Check if this is a new user (no goals yet)
        const goalsResponse = await fetch('/api/goals')
        const goalsData = goalsResponse.ok ? await goalsResponse.json() : { goals: [] }
        const hasGoals = (goalsData.goals || []).length > 0

        // First-message onboarding removed - user should feel relief, not explanation

        // Daily summary (only one per day, only if there's activity)
        const today = new Date().toISOString().split('T')[0]
        const lastSummaryDate = localStorage.getItem('lastDailySummaryDate')
        
        if (lastSummaryDate !== today) {
          const response = await fetch('/api/goals/recent-events?limit=20')
          if (response.ok) {
            const data = await response.json()
            const events = data.events || []
            
            // Only show summary if there's meaningful activity today
            const todayEvents = events.filter((e: any) => {
              const eventDate = new Date(e.ts).toISOString().split('T')[0]
              return eventDate === today
            })
            
            const completed = todayEvents.filter((e: any) => 
              e.kind === 'plan_step_completed' || e.kind === 'result'
            ).length
            const receipts = todayEvents.filter((e: any) => 
              e.kind === 'deliverable_created'
            ).length
            
            if (completed > 0 || receipts > 0) {
              // Calculate time saved (rough estimate: 5 min per task, 15 min per deliverable)
              const timeSavedMinutes = (completed * 5) + (receipts * 15)
              const timeSavedText = timeSavedMinutes < 60 
                ? `${timeSavedMinutes} minutes` 
                : `${Math.floor(timeSavedMinutes / 60)} hour${Math.floor(timeSavedMinutes / 60) !== 1 ? 's' : ''}`
              
              addMessage({
                id: `summary_${Date.now()}`,
                type: 'summary',
                content: `Handled while you were away: ${completed} responsibilit${completed !== 1 ? 'ies' : 'y'} completed${receipts > 0 ? `, ${receipts} deliverable${receipts !== 1 ? 's' : ''} created` : ''}. Time saved: ~${timeSavedText}.`,
                timestamp: new Date().toISOString(),
              })
              localStorage.setItem('lastDailySummaryDate', today)
            }
          }
        }
      } catch (error) {
        console.error('Failed to load onboarding/summary:', error)
      }
    }

    loadOnboardingAndSummary()
  }, [])

  // Load threads on mount and when filter changes
  useEffect(() => {
    const loadThreads = async () => {
      try {
        let statusFilter = ''
        if (threadFilter === 'current') {
          statusFilter = 'status=running,pending'
        } else if (threadFilter === 'needs_you') {
          // Goals that are paused or need approval
          statusFilter = 'status=paused'
        } else if (threadFilter === 'completed') {
          statusFilter = 'status=completed'
        }
        
        const response = await fetch(`/api/goals${statusFilter ? `?${statusFilter}` : ''}`)
        if (response.ok) {
          const data = await response.json()
          const goals = data.goals || []
          
          // Sort by latest activity (updated_at or created_at)
          const sorted = goals.sort((a: any, b: any) => {
            const aTime = new Date(a.updated_at || a.created_at).getTime()
            const bTime = new Date(b.updated_at || b.created_at).getTime()
            return bTime - aTime
          })
          
          setThreads(sorted)
          
          // Auto-select first thread if none selected
          if (!selectedThreadId && sorted.length > 0) {
            setSelectedThreadId(sorted[0].id)
          }
        }
      } catch (error) {
        console.error('Failed to load threads:', error)
      }
    }

    loadThreads()
  }, [threadFilter])

  // Single source of truth: when viewing a thread, hydrate selectedAction from trace (so banner survives refresh)
  useEffect(() => {
    if (!selectedThreadId) return
    fetch(`/api/goals/${selectedThreadId}/trace`)
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        if (data?.ok && data.selectedAction != null) {
          // Action selection is UI-only, no hook state needed
        }
      })
      .catch(() => {})
  }, [selectedThreadId])

  useEffect(() => {
    if (!execState.needsYou) return
    fetch('/api/goals?status=running')
      .then((r) => r.ok ? r.json() : { goals: [] })
      .then((d) => setRunningGoalsCount(Array.isArray(d?.goals) ? d.goals.length : 1))
      .catch(() => setRunningGoalsCount(1))
  }, [execState.needsYou])

  // Filter messages by selected thread
  const filteredMessages = selectedThreadId
    ? messages.filter((m: ChatMessage) => m.goalId === selectedThreadId || !m.goalId)
    : messages

  // When selected thread has a terminal message with runId but no snapshot yet, set partial so fetch runs
  useEffect(() => {
    if (!selectedThreadId) return
    const lastTerminal = [...filteredMessages].reverse().find(m => m.goalId === selectedThreadId && m.data?.terminal)
    if (!lastTerminal?.data?.runId) return
    if (terminalRunSnapshotsByGoalId[selectedThreadId]?.runId === lastTerminal.data.runId) return
    setTerminalRunSnapshotsByGoalId(prev => {
      const existing = prev[selectedThreadId]
      if (existing?.startedAt != null) return prev
      return {
        ...prev,
        [selectedThreadId]: {
          ...existing,
          runId: lastTerminal.data.runId,
          goalId: selectedThreadId,
          terminal: (lastTerminal.data.terminal || 'COMPLETE_WITH_PROOF') as RunReceiptTerminal,
        },
      }
    })
  }, [selectedThreadId, filteredMessages])

  // Fetch run snapshot when we have terminal run with runId but missing snapshot fields
  useEffect(() => {
    const entries = Object.entries(terminalRunSnapshotsByGoalId)
    for (const [goalId, snap] of entries) {
      if (!snap.runId || snap.startedAt != null) continue
      fetch(`/api/reliability/run/${snap.runId}`)
        .then(res => res.ok ? res.json() : null)
        .then(data => {
          if (!data) return
          setTerminalRunSnapshotsByGoalId(prev => ({
            ...prev,
            [goalId]: {
              ...prev[goalId],
              runId: snap.runId,
              goalId,
              terminal: (data.terminal ?? (data.status === 'failed' ? 'FAILED' : null) ?? snap.terminal) as RunReceiptTerminal,
              startedAt: data.startedAt ?? null,
              finishedAt: data.endedAt ?? data.lastEventAt ?? null,
              currentStrategy: data.currentStrategy ?? null,
              proofAnchorCount: data.proof_anchor_count ?? null,
              sideEffectCount: data.side_effect_count ?? null,
              verificationInstructions: data.verificationInstructions ?? null,
              needsYouInstruction: data.needsYouInstruction ?? null,
            },
          }))
        })
        .catch(() => {})
    }
  }, [terminalRunSnapshotsByGoalId])

  const selectedThread = threads.find((t: any) => t.id === selectedThreadId)

  // PHASE 4: Handle stop all (moved to ResponsibilityHeader handler)
  // PHASE 4: Handle show proof (moved to ResponsibilityHeader handler)

  return (
    <div className="flex flex-col h-screen bg-slate-50" role="main" id="main-content">
      <SkipToMainContent />
      {/* PHASE 4: Guard Header (formerly Responsibility Header) */}
      <ResponsibilityHeader
        userId={userId}
        currentResponsibility={currentResponsibility ?? undefined}
        terminalStatusLabel={
          selectedThreadId &&
          currentResponsibility?.goalId === selectedThreadId &&
          terminalRunSnapshotsByGoalId[selectedThreadId]
            ? getTerminalStatusLabel(terminalRunSnapshotsByGoalId[selectedThreadId].terminal)
            : undefined
        }
        onStopAll={handleStopAll}
        onShowProof={handleShowProof}
      />
      
      {/* PART 6: Value Banner */}
      {typeof window !== 'undefined' && <ValueBanner />}
      
      {/* PHASE 5: Post-Action Reassurance */}
      {/* eslint-disable-next-line react/jsx-no-undef */}
      <PostActionReassurance userId={userId} />
      
      {/* PHASE 3: Natural Referral Trigger */}
      {/* eslint-disable-next-line react/jsx-no-undef */}
      <ReferralTriggerBanner userId={userId} />

      {/* Profile applied (firstTask) + POS Brief collapsible */}
      {profileApplied && (
        <div className="px-4 py-2 bg-slate-100 text-slate-700 text-sm border-b border-slate-200" role="status">
          Profile applied.
        </div>
      )}
      {posBrief && !profileApplied && (
        <div className="px-4 py-2 border-b bg-white">
          <button
            type="button"
            onClick={() => setPosBriefOpen((o) => !o)}
            className="flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900"
          >
            {posBriefOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronDown className="h-4 w-4 -rotate-90" />}
            Your operating profile
          </button>
          {posBriefOpen && (
            <div className="mt-2 p-3 rounded border border-slate-200 bg-slate-50 text-sm text-slate-700 prose prose-sm max-w-none">
              <div className="whitespace-pre-wrap">{posBrief}</div>
            </div>
          )}
        </div>
      )}

      {/* Execution mode: Assist me (plans + asks) | Execute for me (default). Deterministic, no auto-submit. */}
      <div className="px-4 py-1.5 border-b bg-white flex items-center gap-2" role="group" aria-label="Execution mode">
        <span className="text-xs text-slate-500 shrink-0">Mode:</span>
        <div className="flex rounded-md border border-slate-200 p-0.5">
          <button
            type="button"
            onClick={() => {
              setExecutionMode('assist')
              fetch('/api/user/execution-mode', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ execution_mode: 'assist' }),
              }).catch(() => {})
            }}
            className={cn(
              'px-2 py-1 text-xs rounded',
              executionMode === 'assist' ? 'bg-slate-200 text-slate-800' : 'text-slate-600 hover:bg-slate-100'
            )}
          >
            Assist me
          </button>
          <button
            type="button"
            onClick={() => {
              setExecutionMode('execute')
              fetch('/api/user/execution-mode', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ execution_mode: 'execute' }),
              }).catch(() => {})
            }}
            className={cn(
              'px-2 py-1 text-xs rounded',
              executionMode === 'execute' ? 'bg-slate-200 text-slate-800' : 'text-slate-600 hover:bg-slate-100'
            )}
          >
            Execute for me
          </button>
        </div>
      </div>

      {/* Action selector: "Here's what I'll do" — can be derived from uiModel if needed */}
      {/* Removed - action summary can be shown via StateShell if needed */}
      {/* Expectation banner: show until first run completes */}
      <AgentExpectationBanner />
      {/* PHASE 3: Usage warning banner (70%/90%/100% thresholds) */}
      <UsageWarningBanner userId={userId} />
      {/* PHASE 5: Grace period reminder banner */}
      <GracePeriodBanner userId={userId} />
      {/* Intent receipt: "I understood this as:" — visible during planning/approval/executing/needs_you/clarify */}
      {execState.intentReceipt?.intentText && ['PLANNING', 'APPROVAL_REQUIRED', 'EXECUTING', 'NEEDS_YOU', 'CLARIFY_INTENT'].includes(uiModel.status) && (
        <IntentReceiptBanner
          receipt={{ ...execState.intentReceipt, intentText: execState.intentReceipt.intentText }}
          onNotRight={() => {
            execActions.deny()
            inputRef.current?.focus()
          }}
        />
      )}
      {/* Hardened StateShell - single source of truth for execution UI */}
      <StateShell
        uiModel={uiModel}
        onApprove={execActions.approve}
        onContinue={execActions.continue}
        onClarify={execActions.clarify}
        onStop={execActions.stop}
        onRetryStream={execActions.retryStream}
        onEditRequest={() => {
          execActions.deny()
        }}
        onShowProof={handleShowProof}
        onShare={(p) => { setSharePayload(p); setShareModalOpen(true) }}
        onOpenSettingsBrowser={() => router.push('/settings')}
        onUpgrade={() => router.push('/pricing')}
        onDismissUpgrade={() => router.push('/app')}
        onExportTrace={async (goalId, _runId) => {
          try {
            const res = await fetch(`/api/goals/${goalId}/trace`)
            if (!res.ok) return
            const data = await res.json()
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = `trace-${goalId}.json`
            a.click()
            URL.revokeObjectURL(url)
          } catch (e) {
            console.error('Export trace failed', e)
          }
        }}
        streamStatus={execState.streamStatus}
        showStillConnecting={watchdog.showStillConnecting}
        showDebug={debugMode}
        onExportBlackBox={execActions.exportBlackBox}
      />

      {/* UI Diagnostics: ?debug=1 or NEXT_PUBLIC_UI_DIAGNOSTICS=1 — production-safe, redacted */}
      {(debugMode || (typeof process !== 'undefined' && process.env.NODE_ENV === 'development')) && (
        <>
          <div className="px-4 py-1 border-b bg-slate-100 flex justify-end gap-2">
            {debugMode && <span className="text-xs text-slate-500 self-center">Diagnostics</span>}
            <Button variant="ghost" size="sm" className="text-xs" onClick={() => setShowDebugPanel((v) => !v)}>
              {showDebugPanel ? 'Hide' : 'Show'}
            </Button>
          </div>
          {showDebugPanel && (
            <div className="px-4 py-2 border-b bg-slate-200 text-xs font-mono space-y-1 max-h-80 overflow-y-auto">
              <div><span className="font-semibold">streamStatus:</span> {execState.streamStatus || '(empty)'}</div>
              <div><span className="font-semibold">runId:</span> {execState.runId ?? '—'}</div>
              <div><span className="font-semibold">goalId:</span> {execState.goalId ?? '—'}</div>
              <div><span className="font-semibold">lastEventId:</span> {execState.lastEventId ?? '—'}</div>
              <div><span className="font-semibold">uiModel (derived):</span> {uiModel.status}</div>
              <div><span className="font-semibold">submitLock:</span> {execState.submitLock.locked ? 'LOCKED' : 'unlocked'}</div>
              <div><span className="font-semibold">connectionState:</span> {execState.connectionState}</div>
              <div><span className="font-semibold">last 20 events (redacted):</span></div>
              <pre className="whitespace-pre-wrap break-all bg-slate-100 p-1 rounded">
                {JSON.stringify(execState.eventsSorted.slice(-20).map((e) => redactForDiagnostics({ id: e.id, kind: e.kind, created_at: e.created_at, runId: e.runId, goalId: e.goalId, data: e.data })), null, 0)}
              </pre>
            </div>
          )}
        </>
      )}

      {/* Step 1: Intent Diff — prevent "wrong task" feeling */}
      {lastIntentDiff && (
        <div className="px-4 py-2 border-b bg-slate-100/80 text-xs text-slate-700 space-y-0.5">
          <div><span className="font-medium text-slate-500">You asked:</span> {lastIntentDiff.youAsked.slice(0, 120)}{lastIntentDiff.youAsked.length > 120 ? '…' : ''}</div>
          <div><span className="font-medium text-slate-500">I understood:</span> {lastIntentDiff.understood}</div>
          <div><span className="font-medium text-slate-500">Plan:</span> {lastIntentDiff.plan}</div>
        </div>
      )}
      
      {/* Legacy header content removed - now in ResponsibilityHeader */}

      {/* Thread Switcher & Filters */}
      <div className="border-b bg-white px-4 py-2 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 flex-1">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="gap-2" title="Switch responsibility">
                <span>{selectedThread ? (() => {
                  const raw = selectedThread.intent_text || selectedThread.type || 'Untitled'
                  return raw.length > 36 ? raw.slice(0, 34) + '…' : raw
                })() : 'All responsibilities'}</span>
                <ChevronDown className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              {threads.map((thread) => (
                <DropdownMenuItem
                  key={thread.id}
                  onClick={() => setSelectedThreadId(thread.id)}
                  className={selectedThreadId === thread.id ? 'bg-slate-100' : ''}
                >
                  <div className="flex flex-col">
                    <span className="font-medium">{thread.intent_text || thread.type || 'Untitled'}</span>
                    <span className="text-xs text-slate-500">{thread.status}</span>
                  </div>
                </DropdownMenuItem>
              ))}
              <DropdownMenuItem
                onClick={() => {
                  setSelectedThreadId(null)
                  setInput('')
                }}
                className="border-t mt-1 pt-2"
              >
                <Plus className="h-4 w-4 mr-2" />
                New responsibility
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        
        {/* Filter Chips */}
        <div className="flex items-center gap-2">
          <Button
            variant={threadFilter === 'all' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setThreadFilter('all')}
          >
            All
          </Button>
          <Button
            variant={threadFilter === 'current' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setThreadFilter('current')}
          >
            Current
          </Button>
          <Button
            variant={threadFilter === 'needs_you' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setThreadFilter('needs_you')}
          >
            Needs you
          </Button>
          <Button
            variant={threadFilter === 'completed' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setThreadFilter('completed')}
          >
            Completed
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="gap-1"
            aria-label="Explain current mode and next steps"
            aria-expanded={false}
            onClick={() => {/* Explain drawer can be local state if needed */}}
          >
            {/* eslint-disable-next-line react/jsx-no-undef */}
            <Info className="h-4 w-4" />
            Explain
          </Button>
        </div>
      </div>

      {/* Local Operator Status */}
      <div className="px-4 pt-4">
        <LocalOperatorStatus userId={userId} />
      </div>

      {/* Context Capsule */}
      <div className="px-4 pt-4">
        <ContextCapsule userId={userId} activeGoalId={selectedThreadId || messages.find(m => m.goalId)?.goalId} />
      </div>

      {/* Chat Messages */}
      <div 
        ref={chatContainerRef}
        className="flex-1 overflow-y-auto px-4 py-6 space-y-4"
      >
            {selectedThreadId && terminalRunSnapshotsByGoalId[selectedThreadId] && (() => {
              const snap = terminalRunSnapshotsByGoalId[selectedThreadId]
              const term = snap.terminal
              if (term !== 'COMPLETE_WITH_PROOF' && term !== 'NEEDS_VERIFICATION' && term !== 'NEEDS_YOU' && term !== 'FAILED') return null
              return (
                <div className="mb-4">
                  <RunReceipt
                    goalTitle={goalTitleByRunId[snap.runId] ?? lastIntentDiff?.youAsked ?? 'Business execution'}
                    terminal={term}
                    startedAt={snap.startedAt}
                    finishedAt={snap.finishedAt}
                    currentStrategy={snap.currentStrategy}
                    proofAnchorCount={snap.proofAnchorCount}
                    sideEffectCount={snap.sideEffectCount}
                    runId={snap.runId}
                    goalId={snap.goalId}
                    verificationInstructions={snap.verificationInstructions}
                    needsYouInstruction={term === 'NEEDS_YOU' ? snap.needsYouInstruction : undefined}
                    responsibilityConfirmation={snap.responsibilityConfirmation}
                  />
                </div>
              )
            })()}
            {filteredMessages.length === 0 && (
              <div className="text-center text-slate-500 mt-12">
                <Sparkles className="h-12 w-12 mx-auto mb-4 text-slate-300" />
                <p className="text-lg">What do you want finished?</p>
                <p className="text-sm mt-2">Assign a responsibility—I'll handle it and show you proof.</p>
              </div>
            )}

            {filteredMessages.map((message) => {
              // RULE 7: Silent mode - show only summary notification for monitor-triggered completions
              const isSilentCompletion = message.data?.operatorMessage?.stage === 'completed' && 
                                        (message.data?.monitorTriggered || message.data?.silentMode)
              
              if (isSilentCompletion) {
                // Show minimal notification instead of full timeline
                return (
                  <div key={message.id} className="mb-2">
                    <div className="px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-lg">
                      <p className="text-sm text-emerald-800">
                        {message.data?.operatorMessage?.summary || message.content}
                      </p>
                      {message.data?.operatorMessage?.completionReport && (
                        <p className="text-xs text-emerald-700 mt-1">
                          {message.data.operatorMessage.completionReport.impact}
                        </p>
                      )}
                    </div>
                  </div>
                )
              }
              
              return (
                <div key={message.id}>
                  <ChatMessage 
                  message={message}
                  onClarificationClick={async (value, explanation) => {
                    // Send clarification answer as user message
                    const clarificationMessage = `${message.content}\n\nI choose: ${value}`
                    setInput(clarificationMessage)
                    
                    // Submit the clarification
                    const form = document.querySelector('form') as HTMLFormElement
                    if (form) {
                      form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }))
                    }
                  }}
                  onMemoryUpdate={async (key, value) => {
                    // PHASE C3: Update memory preference
                    try {
                      const response = await fetch('/api/memory/preference', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ key, value, action: 'update' }),
                      })
                      if (response.ok) {
                        addMessage({
                          id: `memory_update_${Date.now()}`,
                          type: 'confirmation',
                          content: `Updated preference: ${key}`,
                          timestamp: new Date().toISOString(),
                        })
                      } else {
                        const error = await response.json()
                        addMessage({
                          id: `memory_error_${Date.now()}`,
                          type: 'system',
                          content: `Couldn't update: ${error.message || 'Please try again.'}`,
                          timestamp: new Date().toISOString(),
                        })
                      }
                    } catch (error: any) {
                      addMessage({
                        id: `memory_error_${Date.now()}`,
                        type: 'system',
                        content: `Couldn't update: ${error.message || 'Please try again.'}`,
                        timestamp: new Date().toISOString(),
                      })
                    }
                  }}
                  onMemoryDelete={async (key) => {
                    // PHASE C3: Delete memory preference
                    try {
                      const response = await fetch('/api/memory/preference', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ key, action: 'delete' }),
                      })
                      if (response.ok) {
                        addMessage({
                          id: `memory_delete_${Date.now()}`,
                          type: 'confirmation',
                          content: `Forgot preference: ${key}`,
                          timestamp: new Date().toISOString(),
                        })
                      } else {
                        const error = await response.json()
                        addMessage({
                          id: `memory_error_${Date.now()}`,
                          type: 'system',
                          content: `Couldn't forget: ${error.message || 'Please try again.'}`,
                          timestamp: new Date().toISOString(),
                        })
                      }
                    } catch (error: any) {
                      addMessage({
                        id: `memory_error_${Date.now()}`,
                        type: 'system',
                        content: `Couldn't forget: ${error.message || 'Please try again.'}`,
                        timestamp: new Date().toISOString(),
                      })
                    }
                  }}
                  />
                  {/* PHASE 8: Explainability Drawer */}
                  {message.data?.explainability && (
                    <div className="mt-2">
                      <ExplainabilityDrawer 
                        data={message.data.explainability}
                      />
                    </div>
                  )}
                  {/* PHASE 5: Undo/Mitigation UI for execution messages */}
                  {message.type === 'receipt' && message.data?.actionId && (
                    <div className="mt-2">
                      <UndoMitigationUI
                        userId={userId}
                        actionId={message.data.actionId}
                      />
                    </div>
                  )}
                  
                  {/* Proof mini-card: copy link + show "Copied" (no auto-submit) */}
                  {message.type === 'receipt' && message.data?.publicUrl && (
                    <ProofShareCopy publicUrl={message.data.publicUrl} />
                  )}
                  {/* PHASE 6: Share Card for completed tasks */}
                  {message.type === 'receipt' && message.data?.receiptId && (
                    <div className="mt-4">
                      <ShareCard
                        receiptId={message.data.receiptId}
                        task={message.data.task || 'Task completed'}
                        outcome={message.content}
                        timeSaved={message.data.timeSaved || 10}
                        actionsCompleted={message.data.actionsCompleted || 1}
                        publicUrl={message.data.publicUrl}
                        goalId={message.goalId}
                        onShare={() => {
                          // Track share
                          if (message.data?.publicUrl) {
                            const slug = message.data.publicUrl.split('/').pop()
                            if (slug) {
                              fetch(`/api/proof/share?slug=${slug}`, {
                                method: 'POST',
                              }).catch(() => {})
                            }
                          }
                        }}
                      />
                    </div>
                  )}
                </div>
              )
            })}
        <div ref={messagesEndRef} />
      </div>

      {/* PHASE 6: Confidence Dial */}
      <div className="px-4 py-2 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900">
        <ConfidenceDial userId={userId} />
      </div>

      {/* PHASE 7: Memory Correction UI */}
      <div className="px-4 py-2 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900">
        <MemoryCorrectionUI userId={userId} />
      </div>

      {/* Chat Input + 3 example task chips */}
      <div className="border-t bg-white px-4 py-4">
        {/* Clarification handled by StateShell via uiModel */}
        {uiModel.status === 'CLARIFY_INTENT' && (
          <div className="mb-3 p-3 rounded-lg bg-amber-50 border border-amber-200" role="status" aria-live="polite">
            <p className="text-sm font-medium text-amber-900">{uiModel.message}</p>
            {uiModel.planMismatch?.options && uiModel.planMismatch.options.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2">
                {uiModel.planMismatch.options.slice(0, 5).map((opt, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setInput(opt.intentText)}
                    className="text-xs px-3 py-1.5 rounded-full border border-amber-200 bg-white text-amber-800 hover:bg-amber-100 transition-colors"
                  >
                    {opt.label ?? opt.title ?? opt.intentText}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {/* Execution preview shown via StateShell */}
        <div className="flex flex-wrap gap-2 mb-2">
          {[
            { label: 'Write a follow-up email', prompt: 'Write a short follow-up email after a meeting with next steps.' },
            { label: 'Plan my week', prompt: 'Plan my week: morning focus, deep work block, and admin time.' },
            { label: 'Find companies hiring', prompt: 'Find companies hiring for my role and list 5 with links.' },
            { label: 'Turn notes into action steps', prompt: 'Turn these notes into clear action steps I can do this week.' },
          ].map(({ label, prompt }) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                setInput(prompt)
                pendingChipSubmitRef.current = prompt
                const form = document.querySelector('form[data-executeos-input]') as HTMLFormElement
                if (form && prompt.trim()) form.requestSubmit()
              }}
              disabled={execState.submitLock.locked}
              className="text-xs px-3 py-1.5 rounded-full border border-slate-200 bg-slate-50 text-slate-600 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-700 transition-colors disabled:opacity-50"
            >
              {label}
            </button>
          ))}
        </div>
        <form data-executeos-input onSubmit={handleSubmit} className="flex gap-2">
          <Textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="What do you want finished?"
            className="min-h-[60px] resize-none"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                handleSubmit(e)
              }
            }}
          />
          <Button
            type="submit"
            disabled={!input.trim() || execState.submitLock.locked}
            size="lg"
            className="self-end"
          >
            {execState.submitLock.locked ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Send className="h-5 w-5" />
            )}
          </Button>
        </form>
      </div>

      {/* Execution Drawer */}
      <ExecutionDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        content={drawerContent}
        onAction={async (action, data) => {
          // Handle drawer actions (approve, connect, etc.)
          if (action === 'approve') {
            try {
              const response = await fetch(`/api/goals/${data.goalId}/approve-step`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ stepId: data.stepId }),
              })
              if (response.ok) {
                addMessage({
                  id: `approval_${Date.now()}`,
                  type: 'confirmation',
                  content: 'Approved. Continuing.',
                  timestamp: new Date().toISOString(),
                  goalId: data.goalId,
                })
              } else {
                const error = await response.json()
                addMessage({
                  id: `error_approval_${Date.now()}`,
                  type: 'system',
                  content: `Couldn't approve: ${error.message || 'Please try again.'}`,
                  timestamp: new Date().toISOString(),
                  goalId: data.goalId,
                })
              }
            } catch (error) {
              console.error('Failed to approve:', error)
            }
          } else if (action === 'deny') {
            addMessage({
              id: `denial_${Date.now()}`,
              type: 'system',
              content: 'Skipped this step.',
              timestamp: new Date().toISOString(),
              goalId: data.goalId,
            })
          } else if (action === 'connect') {
            router.push('/account#integrations')
          } else if (action === 'upgrade') {
            router.push('/pricing')
          }
          setDrawerOpen(false)
        }}
      />

      {/* Share Artifact Modal (COMPLETED secondary action) */}
      <ShareArtifactModal
        open={shareModalOpen}
        onOpenChange={setShareModalOpen}
        runId={sharePayload?.runId ?? ''}
        goalId={sharePayload?.goalId}
        goalTitle={sharePayload?.goalTitle}
        receiptPayload={
          sharePayload
            ? {
                headline: 'Handled.',
                what_happened: [sharePayload.goalTitle || 'Responsibility completed'],
                proof_summary: 'Proof attached',
                next_step: "You're all set.",
              }
            : undefined
        }
        briefContent={posBrief ?? undefined}
      />

      {/* PHASE 9: Onboarding Flow */}
      {showOnboarding && (
        <OnboardingFlow
          userId={userId}
          onComplete={() => setShowOnboarding(false)}
        />
      )}

      {/* PHASE 3: Panic Confirmation Modal */}
      <PanicConfirmModal
        isOpen={panicModal.isOpen}
        message={panicModal.message}
        clarificationQuestion={panicModal.options?.[0]?.label}
        clarificationOptions={panicModal.options}
        onConfirm={async (value) => {
          setPanicModal({ isOpen: false, message: '' })
          // Handle confirmation - trigger global kill if stop_all selected
          if (value === 'stop_all') {
            try {
              const response = await fetch('/api/execution/global-kill', {
                method: 'POST',
              })
              if (response.ok) {
                const result = await response.json()
                addMessage({
                  id: `panic_${Date.now()}`,
                  type: 'system',
                  content: `Stopped ${result.stopped || 0} running goal(s).`,
                  timestamp: new Date().toISOString(),
                })
                // Refresh to show updated state
                window.location.reload()
              }
            } catch (error: any) {
              addMessage({
                id: `panic_error_${Date.now()}`,
                type: 'system',
                content: `Failed to stop execution: ${error.message}`,
                timestamp: new Date().toISOString(),
              })
            }
          }
        }}
        onCancel={() => {
          setPanicModal({ isOpen: false, message: '' })
        }}
      />

      {/* Proof Overlay (DEV ONLY) */}
      <ProofOverlay
        threadName={selectedThread ? (selectedThread.intent_text || selectedThread.type || 'All') : undefined}
        status={selectedThread?.status}
        lastAction={filteredMessages.length > 0 ? filteredMessages[filteredMessages.length - 1]?.content : undefined}
      />
    </div>
  )
}
