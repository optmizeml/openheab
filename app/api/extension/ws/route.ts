export const dynamic = 'force-dynamic'
/**
 * WebSocket Endpoint for Extension Communication
 * 
 * Handles real-time communication between Chrome extension and server
 * Streams action requests and receives action results
 */

import { NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

// Note: Next.js doesn't natively support WebSocket
// This would need to be implemented via:
// 1. Server-Sent Events (SSE) for one-way streaming
// 2. Separate WebSocket server (e.g., using ws library)
// 3. Or use a service like Pusher/Ably

// For now, we'll create an SSE endpoint and a polling endpoint
// Full WebSocket would require a separate server or upgrade

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams
  const userId = searchParams.get('userId')
  const sessionId = searchParams.get('sessionId')
  
  if (!userId || !sessionId) {
    return new Response('Missing userId or sessionId', { status: 400 })
  }
  
  // Verify session
  const supabase = await createClient()
  const { data: session, error } = await supabase
    .from('extension_sessions')
    .select('*')
    .eq('user_id', userId)
    .eq('session_id', sessionId)
    .single()
  
  if (error || !session) {
    return new Response('Invalid session', { status: 401 })
  }
  
  // Check expiry
  if (new Date(session.expires_at) < new Date()) {
    return new Response('Session expired', { status: 401 })
  }
  
  // Return SSE stream
  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder()
      
      // Send initial connection message
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'connected' })}\n\n`))
      
      // Keep connection alive with ping
      const pingInterval = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'ping' })}\n\n`))
        } catch (error) {
          clearInterval(pingInterval)
        }
      }, 30000) // Every 30 seconds
      
      // Cleanup on close
      request.signal.addEventListener('abort', () => {
        clearInterval(pingInterval)
        controller.close()
      })
    },
  })
  
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  })
}
