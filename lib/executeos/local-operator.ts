/**
 * Local Operator - Server-Side Integration
 * 
 * Coordinates with Chrome extension for browser automation
 * Runs in user's authenticated browser session
 */

import { createClient } from '@/lib/supabase/server'
import { emitEvent } from './engine'
import { checkLocalOperatorAgainstRules, handleViolation } from './user-constitution-prod'

export interface LocalOperatorAction {
  stepId: string
  type: 'click' | 'type' | 'select' | 'upload' | 'download' | 'extract' | 'navigate' | 'screenshot' | 'dom_snapshot'
  selector?: string
  value?: string
  url?: string
  selectors?: Record<string, string>
  fields?: Record<string, string>
  filename?: string
  timeout?: number
  waitAfter?: number
  clear?: boolean
  idempotencyKey: string
  riskLevel: 'low' | 'medium' | 'high'
  approved?: boolean
}

export interface LocalOperatorProof {
  actionId: string
  timestamp: string
  url: string
  title: string
  idempotencyKey: string
  screenshot?: string
  domHash?: string
  domSnapshot?: string
  resultUrl?: string
  resultTitle?: string
  alreadyDone?: boolean
  captchaDetected?: boolean
  approvalRequired?: boolean
}

export interface LocalOperatorResult {
  success: boolean
  result?: any
  error?: string
  proof: LocalOperatorProof
  requiresAssist?: boolean
  assistMessage?: string
  requiresApproval?: boolean
  approvalMessage?: string
  // PHASE 3: Fallback information
  fallbackAvailable?: boolean
  fallbackMethod?: 'browser_operator' | 'assisted' | 'delegated'
  fallbackInstructions?: string
}

/**
 * Check if local operator is available for user
 */
export async function checkLocalOperatorAvailable(userId: string): Promise<{
  available: boolean
  connected: boolean
  sessionId?: string
  error?: string
}> {
  try {
    const supabase = await createClient()
    
    // Check for active extension session
    const { data: session, error } = await supabase
      .from('extension_sessions')
      .select('*')
      .eq('user_id', userId)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
      .single()
    
    if (error || !session) {
      return {
        available: false,
        connected: false,
        error: 'No active extension session',
      }
    }
    
    return {
      available: true,
      connected: true,
      sessionId: session.session_id,
    }
  } catch (error: any) {
    console.error('Failed to check local operator:', error)
    return {
      available: false,
      connected: false,
      error: error.message,
    }
  }
}

/**
 * Send action to local operator (extension)
 */
export async function sendActionToLocalOperator(
  userId: string,
  action: LocalOperatorAction,
  routerOutput?: any
): Promise<LocalOperatorResult> {
  try {
    // PHASE 5: Check local operator action against user rules (CRITICAL - rules override everything)
    const ruleCheck = await checkLocalOperatorAgainstRules(userId, action, routerOutput)
    if (!ruleCheck.passed && ruleCheck.shouldRollback) {
      // Handle violation with rollback and apology
      const violation = ruleCheck.violations[0]
      const handling = await handleViolation(userId, violation, {
        action,
        routerOutput,
      })
      
      return {
        success: false,
        error: handling.apologyMessage,
        proof: {
          actionId: action.stepId,
          timestamp: new Date().toISOString(),
          url: '',
          title: '',
          idempotencyKey: action.idempotencyKey,
        },
        requiresApproval: true,
        approvalMessage: handling.apologyMessage + (handling.fixConfirmation ? ` ${handling.fixConfirmation}` : ''),
      }
    }

    // PHASE 3: Check availability - but don't block, provide fallback
    const availability = await checkLocalOperatorAvailable(userId)
    
    if (!availability.available || !availability.connected) {
      // PHASE 3: Don't return error - return fallback option instead
      const { determineFallback } = await import('./fallback-ladder')
      const fallback = await determineFallback('browser', userId, 'browser automation')
      
      return {
        success: false,
        error: 'Local operator not available',
        proof: {
          actionId: action.stepId,
          timestamp: new Date().toISOString(),
          url: '',
          title: '',
          idempotencyKey: action.idempotencyKey,
        },
        fallbackAvailable: true,
        fallbackMethod: fallback.method as 'browser_operator' | 'assisted' | 'delegated',
        fallbackInstructions: fallback.instructions,
      }
    }
    
    // Store action request (extension will poll or receive via WebSocket)
    const supabase = await createClient()
    
    const { error: storeError } = await supabase
      .from('extension_action_queue')
      .insert({
        user_id: userId,
        session_id: availability.sessionId,
        step_id: action.stepId,
        action_data: action,
        status: 'pending',
        created_at: new Date().toISOString(),
      })
    
    if (storeError) {
      console.error('Failed to queue action:', storeError)
      return {
        success: false,
        error: 'Failed to queue action',
        proof: {
          actionId: action.stepId,
          timestamp: new Date().toISOString(),
          url: '',
          title: '',
          idempotencyKey: action.idempotencyKey,
        },
      }
    }
    
    // Emit event: action queued
    // Note: We'd need runId/goalId from step, but for now just log
    console.log('Action queued for local operator:', action.stepId)
    
    // Return pending result (extension will call back via /api/extension/action)
    return {
      success: true,
      result: {
        queued: true,
        message: 'Action queued for local operator',
      },
      proof: {
        actionId: action.stepId,
        timestamp: new Date().toISOString(),
        url: '',
        title: '',
        idempotencyKey: action.idempotencyKey,
      },
    }
  } catch (error: any) {
    console.error('Failed to send action to local operator:', error)
    return {
      success: false,
      error: error.message,
      proof: {
        actionId: action.stepId,
        timestamp: new Date().toISOString(),
        url: '',
        title: '',
        idempotencyKey: action.idempotencyKey || '',
      },
    }
  }
}

/**
 * Generate idempotency key for action
 */
export function generateIdempotencyKey(action: LocalOperatorAction): string {
  const parts = [
    action.type,
    action.selector || '',
    action.value || '',
    action.url || '',
  ]
  return Buffer.from(parts.join('|')).toString('base64')
}

/**
 * Check if action requires approval
 */
export function requiresApproval(action: LocalOperatorAction): boolean {
  // High risk actions always require approval
  if (action.riskLevel === 'high') {
    return true
  }
  
  // Irreversible actions
  if (action.type === 'upload' || (action.type as string) === 'submit') { // 'submit' not in enum, check as string
    return true
  }
  
  // Financial actions (would need domain detection)
  // For now, check URL patterns
  if (action.url) {
    const financialDomains = ['paypal', 'stripe', 'checkout', 'payment']
    if (financialDomains.some(domain => action.url!.toLowerCase().includes(domain))) {
      return true
    }
  }
  
  return false
}
