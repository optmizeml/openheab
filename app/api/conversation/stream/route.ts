/**
 * Production Conversation Streaming API
 * 
 * PHASE A2: Enable Streaming Everywhere
 * 
 * Uses Server-Sent Events (SSE) to stream responses for all modes
 * - THINK: Stream content tokens
 * - PREPARE: Stream plan steps as generated
 * - EXECUTE: Stream status + progress messages
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { runConversationTurn } from '@/lib/executeos/conversation-handler'
import {
  createStuckRunDetector,
  recordProgress,
  checkIfStuck,
  getHeartbeatMessage,
  cleanupDetector,
} from '@/lib/executeos/stuck-recovery'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  // Auth guard
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  try {
    const body = await request.json()
    const { message, intentEnvelope: rawEnvelope } = body

    if (!message || typeof message !== 'string') {
      return new Response('Message is required', { status: 400 })
    }

    // Step 1: Persist IntentEnvelope when provided
    if (rawEnvelope && typeof rawEnvelope === 'object' && typeof rawEnvelope.userText === 'string' && typeof rawEnvelope.source === 'string' && typeof rawEnvelope.clientActionId === 'string') {
      try {
        const { createClient } = await import('@/lib/supabase/server')
        const { persistIntentEnvelope } = await import('@/lib/executeos/persist-intent')
        const supabase = await createClient()
        await persistIntentEnvelope(supabase, userId, rawEnvelope as import('@/lib/executeos/intent-envelope').IntentEnvelope)
      } catch (e) {
        console.warn('Intent envelope persist failed:', e)
      }
    }

    const startTime = Date.now()
    const requestId = `stream_${Date.now()}_${Math.random().toString(36).substring(7)}`

    // PHASE 3: Create stuck run detector
    const detector = createStuckRunDetector(requestId)

    // Create a ReadableStream for SSE
    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder()
        
        // Layer 1: Immediate intent lock (0–200ms). Show "I understand. I'm going to: …" before planning.
        const { streamingTracker } = await import('@/lib/executeos/streaming/performance-budgets')
        streamingTracker.recordFirstResponse(requestId)
        controller.enqueue(encoder.encode('data: {"type":"status","message":"I\'m on it."}\n\n'))
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({
          type: 'intent_receipt',
          parsedGoal: (typeof message === 'string' ? message : '').slice(0, 500),
          intentText: typeof message === 'string' ? message : '',
          domain: 'other',
          immediate: true,
        })}\n\n`))
        
        // PHASE 3: Start heartbeat timer
        const heartbeatInterval = setInterval(() => {
          const heartbeatMsg = getHeartbeatMessage(requestId)
          if (heartbeatMsg) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({
              type: 'heartbeat',
              message: heartbeatMsg,
            })}\n\n`))
          }
          
          // Check if stuck
          const { isStuck, recoveryState } = checkIfStuck(requestId)
          if (isStuck && recoveryState) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({
              type: 'recovery_mode',
              recoveryState,
            })}\n\n`))
          }
        }, 15000) // Every 15 seconds

        // First Concrete Output contract: by T+1500ms must show plan_preview OR clarify OR first_draft
        const firstConcreteState = { sent: false }
        const deadlineMs = 1500
        const deadlineTimer = setTimeout(() => {
          if (!firstConcreteState.sent) {
            firstConcreteState.sent = true
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({
              type: 'status',
              message: 'Still working — generating the plan',
            })}\n\n`))
          }
        }, deadlineMs)
        
        try {
          // PHASE 6: Start performance tracking
          const { streamingTracker } = await import('@/lib/executeos/streaming/performance-budgets')
          
          // PHASE 3: Record router progress
          recordProgress(requestId, 'router')
          
          // Run conversation turn with streaming support (onModeDetected: emit "Handling it." within 300ms of EXECUTE)
          const result = await runConversationTurn({
            message,
            executionEnabled: true,
            userId,
            runId: requestId,
            onModeDetected: (mode) => {
              if (mode === 'EXECUTE') {
                controller.enqueue(encoder.encode('data: {"type":"status","message":"Handling it."}\n\n'))
              }
            },
          })
          
          // PHASE 6: Track mode and start streaming
          streamingTracker.start(requestId, result.mode)
          streamingTracker.recordStreamingStart(requestId)
          
          // PHASE 3: Record completion progress
          if (result.mode === 'THINK') {
            recordProgress(requestId, 'content')
          } else if (result.mode === 'PREPARE') {
            recordProgress(requestId, 'planning')
          } else if (result.mode === 'EXECUTE') {
            recordProgress(requestId, 'execution')
          }
          
          // Clear heartbeat interval
          clearInterval(heartbeatInterval)

          // Refined intent receipt after router (domain, mode); keep intentText so banner stays correct
          const ro = result.routerOutput as { domain?: string; confidence?: { mode?: number; domain?: number; actionability?: number }; requiresClarification?: boolean; selectedAction?: unknown } | undefined
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({
            type: 'intent_receipt',
            intentText: typeof message === 'string' ? message : '',
            parsedGoal: (typeof message === 'string' ? message : '').slice(0, 500),
            domain: ro?.domain ?? 'other',
            mode: result.mode,
            confidence: ro?.confidence ? { score: ro.confidence.mode ?? 0.5, reasons: [] } : { score: 0.5, reasons: [] },
            needsClarification: result.response?.clarificationQuestion != null || ro?.requiresClarification === true,
          })}\n\n`))

          // Action selector: emit action_selected so UI can show "Here's what I'll do"
          if (ro?.selectedAction) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'action_selected', payload: ro.selectedAction })}\n\n`))
          }

          // If clarification needed, send immediately (counts as first concrete output)
          if (result.response?.clarificationQuestion) {
            firstConcreteState.sent = true
            clearTimeout(deadlineTimer)
            const opts = result.response.clarificationOptions
            const suggestedOptions = Array.isArray(opts) && opts.length > 0
              ? opts.map((o: { label?: string; value?: string }) => o.label ?? o.value ?? String(o))
              : ['Find something for me', 'Draft or create content', 'Do a task in my browser']
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({
              type: 'clarification',
              question: result.response.clarificationQuestion,
              options: suggestedOptions,
            })}\n\n`))
            controller.close()
            return
          }

          // Fast plan preview (2–5 bullets) for PREPARE/EXECUTE — satisfies T+1500ms contract; no execution
          if (result.mode === 'PREPARE' || result.mode === 'EXECUTE') {
            const { buildFastPlanPreview } = await import('@/lib/executeos/fast-plan-preview')
            const selectedAction = (ro?.selectedAction as import('@/lib/executeos/action-selector').SelectedAction | undefined) ?? null
            const preview = buildFastPlanPreview(message, selectedAction, result.mode)
            firstConcreteState.sent = true
            clearTimeout(deadlineTimer)
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({
              type: 'plan_preview',
              steps: preview.steps,
              source: preview.source,
            })}\n\n`))
          }

          // THINK mode: Draft-first — send first_draft within 1.5s to satisfy contract, then stream
          if (result.mode === 'THINK' && result.response?.content) {
            const content = result.response.content
            const chunkSize = 30 // Characters per chunk
            firstConcreteState.sent = true
            clearTimeout(deadlineTimer)

            if (content.length > 0) {
              const firstChunk = content.substring(0, Math.min(chunkSize, content.length))
              streamingTracker.recordFirstToken(requestId)
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                type: 'first_draft',
                draft: firstChunk,
              })}\n\n`))
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                type: 'content_chunk',
                chunk: firstChunk,
              })}\n\n`))
            }
            
            // Stream remaining chunks with minimal delay
            for (let i = chunkSize; i < content.length; i += chunkSize) {
              const chunk = content.substring(i, i + chunkSize)
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                type: 'content_chunk',
                chunk,
              })}\n\n`))
              
              // Minimal delay for smooth streaming (30ms)
              await new Promise(resolve => setTimeout(resolve, 30))
            }
            
            // PHASE 6: Check performance budget
            const budgetCheck = streamingTracker.checkBudget(requestId)
            if (!budgetCheck.withinBudget) {
              console.warn(`[Performance] Budget violations for ${requestId}:`, budgetCheck.violations)
            }
            
            const metrics = streamingTracker.finish(requestId)
            
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({
              type: 'complete',
              mode: result.mode,
              routerOutput: result.routerOutput,
              memorySurfaces: result.response?.memorySurfaces, // PHASE C3: Include memory surfaces
              performanceMetrics: metrics, // PHASE 6: Include performance metrics
            })}\n\n`))
            
            // PHASE 3: Clean up detector
            cleanupDetector(requestId)
            clearInterval(heartbeatInterval)
            clearTimeout(deadlineTimer)
            controller.close()
            return
          }

          // PREPARE mode: Stream plan steps as they're generated
          if (result.mode === 'PREPARE' && result.response?.plan) {
            controller.enqueue(encoder.encode('data: {"type":"status","message":"Creating your plan..."}\n\n'))
            
            const plan = result.response.plan
            
            // Stream plan steps one by one for better perceived performance
            if (plan.steps && plan.steps.length > 0) {
              // Send first step immediately (within 150ms target)
              const firstStep = plan.steps[0]
              streamingTracker.recordStepUpdate(requestId)
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                type: 'plan_step',
                step: {
                  id: firstStep.id,
                  description: firstStep.description,
                  title: firstStep.title || firstStep.description,
                  status: 'pending',
                },
                stepIndex: 0,
                totalSteps: plan.steps.length,
              })}\n\n`))
              
              // Stream remaining steps with minimal delay for smooth UX
              for (let i = 1; i < plan.steps.length; i++) {
                streamingTracker.recordStepUpdate(requestId)
                const step = plan.steps[i]
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                  type: 'plan_step',
                  step: {
                    id: step.id,
                    description: step.description,
                    title: step.title || step.description,
                    status: 'pending',
                  },
                  stepIndex: i,
                  totalSteps: plan.steps.length,
                })}\n\n`))
                
                // Reduced delay for faster perceived speed (20ms instead of 50ms)
                await new Promise(resolve => setTimeout(resolve, 20))
              }
            }
            
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({
              type: 'plan_complete',
              plan,
              mode: result.mode,
            })}\n\n`))
            clearTimeout(deadlineTimer)
            controller.close()
            return
          }

          // EXECUTE mode: create goal+run only when not Assist plan-only (Assist requires approval first)
          // "Handling it." already sent via onModeDetected when mode was detected
          if (result.mode === 'EXECUTE') {
            const plan = result.response?.plan ?? null
            const assistPlanOnly = result.response?.assistPlanOnly === true
            const approvalRequired = result.response?.approvalRequired === true

            if (assistPlanOnly || approvalRequired) {
              // Assist mode: emit plan + approval_required; do NOT create goal/run until user approves
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                type: 'execution_plan',
                plan,
                assistPlanOnly: true,
                approvalRequired: true,
                approvalMessage: result.response?.approvalMessage ?? 'Approve to execute this plan.',
              })}\n\n`))
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                type: 'approval_required',
                plan,
                message: result.response?.approvalMessage ?? 'Approve to execute this plan.',
              })}\n\n`))
              clearTimeout(deadlineTimer)
              controller.close()
              return
            }

            // Safety: execution cannot start without goalId (envelope required to create goal)
            if (!rawEnvelope || typeof rawEnvelope.userText !== 'string' || typeof rawEnvelope.source !== 'string' || typeof rawEnvelope.clientActionId !== 'string') {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                type: 'error',
                message: 'Execution failed to start. Missing intent.',
              })}\n\n`))
              clearTimeout(deadlineTimer)
              controller.close()
              return
            }

            try {
              const { createGoalFromIntent, RunAlreadyActiveError } = await import('@/lib/executeos/engine')
              const ro = result.routerOutput as { selectedAction?: unknown; domain?: string; confidence?: unknown; requiresClarification?: boolean }
              const runMetadata = ro?.selectedAction
                ? {
                    selectedAction: ro.selectedAction as import('@/lib/executeos/action-selector').SelectedAction,
                    intentReceipt: {
                      parsedGoal: message.slice(0, 500),
                      domain: ro.domain ?? 'other',
                      mode: result.mode,
                      confidence: ro.confidence,
                      needsClarification: ro.requiresClarification === true,
                    },
                    intentText: message,
                  }
                : { intentReceipt: { parsedGoal: message.slice(0, 500), domain: ro?.domain ?? 'other', mode: result.mode }, intentText: message }
              const { goalId, runId } = await createGoalFromIntent(
                userId,
                rawEnvelope as import('@/lib/executeos/engine').IntentEnvelopeForGoal,
                undefined,
                runMetadata
              )
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                type: 'execution_plan',
                plan,
              })}\n\n`))
              controller.enqueue(encoder.encode('data: {"type":"status","message":"Starting execution..."}\n\n'))
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                type: 'execution_started',
                plan,
                goalId,
                runId,
                status: 'RUN_STARTED',
              })}\n\n`))
            } catch (err: any) {
              console.error('createGoalFromIntent failed:', err)
              clearTimeout(deadlineTimer)
              if (err?.code === 'RUN_ALREADY_ACTIVE' && err.goalId && err.runId) {
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                  type: 'error',
                  error: 'RUN_ALREADY_ACTIVE',
                  goalId: err.goalId,
                  runId: err.runId,
                  message: 'A run is already active for this goal.',
                })}\n\n`))
              } else {
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                  type: 'error',
                  message: 'Execution failed to start.',
                })}\n\n`))
              }
            }
            controller.close()
            return
          }

          // Fallback: Send complete result
          firstConcreteState.sent = true
          clearTimeout(deadlineTimer)
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({
            type: 'complete',
            mode: result.mode,
            routerOutput: result.routerOutput,
            response: result.response,
            memorySurfaces: result.response?.memorySurfaces, // PHASE C3: Include memory surfaces
          })}\n\n`))
          
          // PHASE 3: Clean up detector
          cleanupDetector(requestId)
          clearInterval(heartbeatInterval)
          controller.close()
        } catch (error: any) {
          clearTimeout(deadlineTimer)
          // PHASE 3: Check if stuck before error
          const { isStuck, recoveryState } = checkIfStuck(requestId)
          if (isStuck && recoveryState) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({
              type: 'recovery_mode',
              recoveryState,
            })}\n\n`))
          }
          
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({
            type: 'error',
            message: error.message || 'Failed to process',
          })}\n\n`))
          
          // PHASE 3: Clean up detector
          cleanupDetector(requestId)
          clearInterval(heartbeatInterval)
          controller.close()
        }
      },
    })

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    })
  } catch (error: any) {
    // Capture error in Sentry
    const { captureException } = await import('@/lib/utils/sentry-integration')
    const requestId = crypto.randomUUID()
    const auth = await requireAuth(request)
    const userId = auth instanceof NextResponse ? undefined : auth.userId
    captureException(error, {
      userId,
      requestId,
      action: 'conversation_stream',
      mode: 'streaming',
    })
    
    return new Response(
      JSON.stringify({ error: error.message || 'Failed to process conversation' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    )
  }
}
