/**
 * Demo Conversation Streaming API
 * 
 * PHASE 4: Streaming for perceived speed
 * 
 * Uses Server-Sent Events (SSE) to stream responses
 */

import { NextRequest } from 'next/server'
import { runConversationTurn } from '@/lib/executeos/conversation-handler'
import { getOpenAIClient } from '@/lib/openai'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: NextRequest) {
  try {
    const { message } = await request.json()

    if (!message || typeof message !== 'string') {
      return new Response('Message is required', { status: 400 })
    }

    // Create a ReadableStream for SSE
    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder()
        
        // Send initial "I'm on it" message immediately (within 150ms)
        controller.enqueue(encoder.encode('data: {"type":"status","message":"I\'m on it."}\n\n'))
        
        try {
          // Run conversation turn
          const result = await runConversationTurn({
            message,
            executionEnabled: false,
            userId: undefined,
            runId: undefined,
          })

          // If clarification needed, send immediately
          if (result.response?.clarificationQuestion) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({
              type: 'clarification',
              question: result.response.clarificationQuestion,
              options: result.response.clarificationOptions,
            })}\n\n`))
            controller.close()
            return
          }

          // If THINK mode, stream content
          if (result.mode === 'THINK' && result.response?.content) {
            // Stream content immediately (no "Writing..." status for faster perceived speed)
            // For demo, we'll stream the content in chunks
            // In production, this would stream from OpenAI directly
            const content = result.response.content
            const chunkSize = 30 // Larger chunks for faster perceived streaming
            
            // Send first chunk immediately for < 300ms perceived first token
            if (content.length > 0) {
              const firstChunk = content.substring(0, Math.min(chunkSize, content.length))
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
              
              // Minimal delay for smooth streaming (reduced from 50ms to 30ms)
              await new Promise(resolve => setTimeout(resolve, 30))
            }
            
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({
              type: 'complete',
              mode: result.mode,
              routerOutput: result.routerOutput,
            })}\n\n`))
            controller.close()
            return
          }

          // If PREPARE mode, stream plan
          if (result.mode === 'PREPARE' && result.response?.plan) {
            controller.enqueue(encoder.encode('data: {"type":"status","message":"Planning..."}\n\n'))
            
            const plan = result.response.plan
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({
              type: 'plan',
              plan,
              mode: result.mode,
            })}\n\n`))
            controller.close()
            return
          }

          // If EXECUTE mode, stream plan explanation
          if (result.mode === 'EXECUTE' && result.response?.plan) {
            controller.enqueue(encoder.encode('data: {"type":"status","message":"Creating plan..."}\n\n'))
            
            const plan = result.response.plan
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({
              type: 'execution_plan',
              plan,
              mode: result.mode,
            })}\n\n`))
            controller.close()
            return
          }

          // Fallback
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({
            type: 'complete',
            mode: result.mode,
            routerOutput: result.routerOutput,
            response: result.response,
          })}\n\n`))
          controller.close()
        } catch (error: any) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({
            type: 'error',
            message: error.message || 'Failed to process',
          })}\n\n`))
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
    return new Response(
      JSON.stringify({ error: error.message || 'Failed to process conversation' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    )
  }
}
