/**
 * MUTUAL PASSIVE RENEWAL CRON — Background Job
 * 
 * Handles expiry and renewal of mutual passive trust windows.
 */

import { NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { checkGuardianAndDisableIfNeeded } from '@/lib/mutual-passive/safety'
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

    // Check guardian and disable if needed
    const disabledCount = await checkGuardianAndDisableIfNeeded(supabase)

    // Find expired trust windows
    const now = new Date().toISOString()
    const { data: expiredRelationships } = await supabase
      .from('counterparty_relationships')
      .select('id, org_a_id, org_b_fingerprint, trust_window_until')
      .eq('trust_mode', 'mutual_passive')
      .not('trust_window_until', 'is', null)
      .lt('trust_window_until', now)

    if (!expiredRelationships || expiredRelationships.length === 0) {
      return new Response(
        JSON.stringify({
          processed: 0,
          renewed: 0,
          demoted: 0,
          disabled: disabledCount,
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      )
    }

    const batchSize = parseInt(process.env.MUTUAL_PASSIVE_BATCH || '100', 10)
    const relationshipsToProcess = expiredRelationships.slice(0, batchSize)

    let renewed = 0
    let demoted = 0

    for (const relationship of relationshipsToProcess) {
      try {
        // Get window start (7 days before expiry)
        const windowEnd = new Date(relationship.trust_window_until!)
        const windowStart = new Date(windowEnd)
        windowStart.setDate(windowStart.getDate() - 7)

        // Count new irreversible canonical settlements during window
        const { data: settlements } = await supabase
          .from('settlement_records')
          .select('id, finality_level, canonical, settled_at')
          .or(`org_a_id.eq.${relationship.org_a_id},org_b_id.eq.${relationship.org_a_id}`)
          .eq('finality_level', 'irreversible')
          .eq('canonical', true)
          .gte('settled_at', windowStart.toISOString())
          .lte('settled_at', windowEnd.toISOString())

        const newIrreversibleCount = settlements?.length || 0

        if (newIrreversibleCount >= 2) {
          // Renew: extend window by 7 days
          const newWindowEnd = new Date()
          newWindowEnd.setDate(newWindowEnd.getDate() + 7)

          await supabase
            .from('counterparty_relationships')
            .update({
              trust_window_until: newWindowEnd.toISOString(),
              updated_at: new Date().toISOString(),
            })
            .eq('id', relationship.id)

          renewed++
        } else {
          // Demote to provisional
          await supabase
            .from('counterparty_relationships')
            .update({
              trust_mode: 'provisional',
              trust_window_until: null,
              updated_at: new Date().toISOString(),
            })
            .eq('id', relationship.id)

          demoted++
        }
      } catch (error) {
        console.error(`[MPNL Renewal] Failed to process relationship ${relationship.id}:`, error)
      }
    }

    return new Response(
      JSON.stringify({
        processed: relationshipsToProcess.length,
        renewed,
        demoted,
        disabled: disabledCount,
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }
    )
  } catch (error: any) {
    console.error('[MPNL Renewal Cron] Failed:', error)
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }
}
