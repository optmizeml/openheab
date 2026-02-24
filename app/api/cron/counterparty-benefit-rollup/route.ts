/**
 * COUNTERPARTY BENEFIT ROLLUP CRON — Background Job
 * 
 * Pre-computes benefit summaries for fast display on verification pages.
 */

import { NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { computeCounterpartyBenefit } from '@/lib/mutual-passive/benefit-engine'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  // Verify cron secret
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response('Unauthorized', { status: 401 })
  }

  try {
    const supabase = await createClient()

    // Check guardian mode
    let guardianMode = 'normal'
    try {
      const { data: guardianState } = await supabase
        .from('system_protocol_state')
        .select('mode')
        .limit(1)
        .maybeSingle()
      guardianMode = (guardianState?.mode as string) || 'normal'
    } catch {
      // Assume normal
    }

    const isGuardianDegraded =
      guardianMode === 'degraded' || guardianMode === 'unsafe' || guardianMode === 'halted'

    // Get unique org + fingerprint pairs from encounters in last 30 days
    const thirtyDaysAgo = new Date()
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)

    const { data: encounters } = await supabase
      .from('counterparty_encounters')
      .select('organization_id, counterparty_fingerprint')
      .gte('last_seen_at', thirtyDaysAgo.toISOString())
      .order('last_seen_at', { ascending: false })

    if (!encounters || encounters.length === 0) {
      return new Response(
        JSON.stringify({
          processed: 0,
          updated: 0,
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      )
    }

    // Get unique pairs
    const uniquePairs = new Map<string, { orgId: string; fingerprint: string }>()
    for (const encounter of encounters) {
      const e = encounter as any
      const key = `${e.organization_id}:${e.counterparty_fingerprint}`
      if (!uniquePairs.has(key)) {
        uniquePairs.set(key, {
          orgId: e.organization_id,
          fingerprint: e.counterparty_fingerprint,
        })
      }
    }

    const batchSize = parseInt(process.env.BENEFIT_ROLLUP_BATCH || '200', 10)
    const pairsToProcess = Array.from(uniquePairs.values()).slice(0, batchSize)

    let updated = 0

    for (const pair of pairsToProcess) {
      try {
        // Compute benefit
        const benefit = await computeCounterpartyBenefit(supabase, {
          orgAId: pair.orgId,
          orgBFingerprint: pair.fingerprint,
          windowDays: 30,
        })

          // Upsert rollup (even if guardian degraded, store but mark ineligible)
          await supabase
            .from('counterparty_benefit_rollups')
            .upsert(
              {
                org_a_id: pair.orgId,
                org_b_fingerprint: pair.fingerprint,
                window_days: 30,
                irreversible_events: benefit.irreversibleEvents,
                must_rely_events: benefit.mustRelyEvents,
                conflict_events: benefit.conflictEvents,
                receipt_verifications: benefit.receiptVerifications,
                proof_page_opens: benefit.proofPageOpens,
                proof_publications: benefit.proofPublications,
                counterfactual_executions: benefit.counterfactualExecutions,
                estimated_manual_checks_avoided: benefit.estimatedManualChecksAvoided,
                estimated_followups_avoided: benefit.estimatedFollowupsAvoided,
                computed_at: benefit.computedAt,
                updated_at: new Date().toISOString(),
                // APN fields
                finalized_count: benefit.finalizedCount,
                must_rely_count: benefit.mustRelyCount,
                irreversible_count: benefit.irreversibleCount,
                conflict_count: benefit.conflictCount,
                counterfactual_count: benefit.counterfactualCount,
                apn_eligible: benefit.apnEligible,
                apn_reason_code: benefit.apnReasonCode,
                apn_line: benefit.apnLine || null,
                apn_copy_version: benefit.apnCopyVersion,
              },
              {
                onConflict: 'org_a_id,org_b_fingerprint,window_days',
              }
            )

        updated++
      } catch (error) {
        console.error(`[RMB Rollup] Failed to process pair ${pair.orgId}:${pair.fingerprint}:`, error)
      }
    }

    return new Response(
      JSON.stringify({
        processed: pairsToProcess.length,
        updated,
        guardianMode,
        skippedDueToGuardian: isGuardianDegraded,
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }
    )
  } catch (error: any) {
    console.error('[RMB Rollup Cron] Failed:', error)
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }
}
