/**
 * RECEIPT ARTIFACT API — Internal UI Route
 * 
 * GET /api/org/[id]/outcomes/[outcomeKey]/receipt
 * 
 * Returns receipt artifact for an outcome.
 * 
 * IMPORTANT: This is an INTERNAL UI route only.
 * Requires auth + org membership.
 * External integrators use OperationalState endpoints.
 */

import { NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { computeOwnedOutcomes } from '@/lib/oom/outcome-ownership'
import { respondError } from '@/lib/protocol/respond'
import {
  buildReceiptEnvelope,
  generatePlainTextReceipt,
  validateReceiptArtifactNoPII,
} from '@/lib/oom/receipt-artifact'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; outcomeKey: string }> }
) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return respondError('Unauthorized', 401)
    }

    const { id: organizationId, outcomeKey } = await params

    // Verify user is member of organization
    const { data: orgMember } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('organization_id', organizationId)
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle()

    if (!orgMember) {
      return respondError('Organization not found or access denied', 403)
    }

    // Load outcomes
    const outcomes = await computeOwnedOutcomes(organizationId)
    const outcome = outcomes.find((o) => o.outcome_key === outcomeKey)

    if (!outcome) {
      return respondError('Outcome not found', 404)
    }

    // Check guardian status
    let guardianMode: 'normal' | 'degraded' | 'unsafe' | 'halted' = 'normal'
    try {
      const { data: guardianState } = await supabase
        .from('system_protocol_state')
        .select('mode')
        .limit(1)
        .maybeSingle()

      const mode = (guardianState?.mode as string) || 'normal'
      guardianMode = (mode as typeof guardianMode) || 'normal'
    } catch {
      // Table might not exist
    }

    // Build receipt envelope (canonical + hash + optional signature)
    const envelope = await buildReceiptEnvelope(outcome, organizationId, guardianMode)

    // Validate no PII (already done in buildReceiptEnvelope, but double-check)
    try {
      validateReceiptArtifactNoPII(envelope.artifact)
    } catch (error: any) {
      console.error('[Receipt] PII validation failed:', error.message)
      return respondError('Receipt validation failed: privacy violation', 500)
    }

    // Get format query param
    const format = request.nextUrl.searchParams.get('format') || 'json'

    // Return response
    if (format === 'text') {
      // Return plain text receipt
      const plainText = generatePlainTextReceipt(envelope)
      return new Response(plainText, {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'X-ExecutionOS-Internal': 'true',
          'X-ExecutionOS-Guardian-Mode': guardianMode,
          'Cache-Control': 'private, max-age=60',
        },
      })
    }

    // Return JSON envelope
    return new Response(JSON.stringify(envelope, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'X-ExecutionOS-Internal': 'true',
        'X-ExecutionOS-Guardian-Mode': guardianMode,
        'Cache-Control': 'private, max-age=60',
      },
    })
  } catch (error: any) {
    console.error('[Receipt] Failed:', error)
    return respondError(error.message || 'Failed to generate receipt', 500)
  }
}
