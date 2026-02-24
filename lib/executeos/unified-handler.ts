/**
 * Unified Handler
 * 
 * ⚠️ DEPRECATED: This handler bypasses the canonical conversation pipeline.
 * 
 * PHASE 2: All entry points MUST use the canonical pipeline in conversation-handler.ts
 * This file is kept for backward compatibility but redirects to the canonical pipeline.
 * 
 * DO NOT USE THIS HANDLER - Use runConversationTurn from conversation-handler.ts instead.
 */

import { runConversationTurn } from './conversation-handler'
import type { IntelligenceMode } from './intelligence-modes'

export interface UnifiedRequest {
  message: string
  userId: string
  context?: {
    conversationHistory?: Array<{ role: 'user' | 'assistant'; content: string }>
    attachments?: Array<{ type: string; content: string | Buffer }>
  }
}

export interface UnifiedResponse {
  mode: IntelligenceMode
  content: string
  plan?: any
  execution?: any
  proof?: any
  citations?: string[]
  requiresClarification: boolean
  clarificationQuestion?: string
  clarificationChips?: string[]
}

/**
 * Handle unified request
 * 
 * ⚠️ DEPRECATED: Redirects to canonical pipeline
 * 
 * This function now redirects to runConversationTurn to ensure all requests
 * go through the canonical pipeline with all safety guards.
 */
export async function handleUnifiedRequest(
  request: UnifiedRequest
): Promise<UnifiedResponse> {
  // PHASE 2: Redirect to canonical pipeline
  // This ensures all requests go through:
  // - Human Fallibility Guard
  // - Risk Intelligence
  // - All other safety phases
  const result = await runConversationTurn({
    message: request.message,
    executionEnabled: true, // Assume execution enabled for unified requests
    userId: request.userId,
  })

  // Convert to UnifiedResponse format for backward compatibility
  return {
    mode: result.mode as IntelligenceMode,
    content: result.response?.content || '',
    plan: result.response?.plan,
    requiresClarification: !!result.response?.clarificationQuestion,
    clarificationQuestion: result.response?.clarificationQuestion,
    clarificationChips: result.response?.clarificationOptions?.map(opt => opt.label),
  }
}

/**
 * ⚠️ DEPRECATED: All handlers below are deprecated.
 * Use conversation-handler.ts canonical pipeline instead.
 * 
 * This file is kept for backward compatibility only.
 * All code below this comment is dead code and should not be used.
 */
