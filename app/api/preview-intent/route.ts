/**
 * Fast preview endpoint: Returns intent classification and preview without execution.
 * Must run in <150ms. No browser. No tool calls. No DB writes.
 * PHASE 2: Provides fast preview to update receipt card non-jarringly.
 */

import { NextRequest } from 'next/server'
import { routeIntent } from '@/lib/executeos/router'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function POST(request: NextRequest) {
  try {
    const { intent, url } = await request.json()
    
    if (!intent || typeof intent !== 'string') {
      return respondError('Intent required', 400)
    }

    const startTime = Date.now()
    
    // Fast router classification (no browser, no DB writes)
    const routerOutput = await routeIntent(intent, 'preview-user', 'preview-run')
    
    // Extract domain from URL if provided
    let likelyDomain: string | null = null
    if (url) {
      try {
        const urlObj = new URL(url)
        likelyDomain = urlObj.hostname.replace('www.', '')
      } catch {
        // Invalid URL, use router domain
        likelyDomain = routerOutput.domain || null
      }
    } else {
      likelyDomain = routerOutput.domain || null
    }
    
    // Generate preview steps from goal type
    const goalType = routerOutput.mode || 'general'
    let previewSteps: string[] = []
    let expectedVerification = 'I\'ll confirm when complete.'
    
    switch (goalType) {
      case 'THINK':
        previewSteps = [
          'Analyzing your request',
          'Preparing response',
        ]
        expectedVerification = 'Response provided'
        break
      case 'PREPARE':
        previewSteps = [
          'Creating plan',
          'Reviewing steps',
        ]
        expectedVerification = 'Plan ready for approval'
        break
      case 'EXECUTE':
        previewSteps = [
          'Executing actions',
          'Confirming completion',
        ]
        expectedVerification = 'Actions completed and verified'
        break
      default:
        previewSteps = [
          'Understanding your request',
          'Taking action',
        ]
    }
    
    // Determine requirements (domain may be connector name when mapped)
    const domainStr = routerOutput.domain as string
    const requiresLogin = domainStr === 'gmail' || domainStr === 'calendar' || domainStr === 'slack'
    const requiresApproval = goalType === 'EXECUTE' && (domainStr === 'gmail' || domainStr === 'calendar')
    const highRiskDomain = ['pay', 'bank', 'credit', 'card', 'purchase'].some(kw => intent.toLowerCase().includes(kw))
    
    // Time expectation (rough estimate based on goal type and domain)
    let timeExpectation: 'quick' | 'moment' | 'minute' = 'moment'
    if (goalType === 'THINK') {
      timeExpectation = 'quick'
    } else if (goalType === 'EXECUTE' && previewSteps.length > 3) {
      timeExpectation = 'minute'
    }
    
    const duration = Date.now() - startTime
    const payload = {
      requested: intent,
      likelyDomain,
      previewSteps,
      expectedVerification,
      requiresLogin,
      requiresApproval,
      highRiskDomain,
      goalType,
      timeExpectation,
      _meta: { duration },
    }
    return respond(
      buildState({
        subject: { type: 'preview', fingerprint: intent.slice(0, 64) },
        state: 'preview_ready',
        proof: { chain_proof: payload },
      })
    )
  } catch (error: any) {
    console.error('Preview intent error:', error)
    return respondError(error.message || 'Preview failed', 500)
  }
}
