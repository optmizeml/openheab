/**
 * ENROLLMENT READINESS CRON — Background Job
 * 
 * Checks counterparty readiness and generates enrollment packs.
 * Runs periodically to compute readiness scores.
 */

import { NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { computeCounterpartyReadiness } from '@/lib/enrollment/readiness-scoring'
import { generateEnrollmentPack } from '@/lib/enrollment/pack-generation'
import { shouldDeliverPack, deliverEnrollmentPack } from '@/lib/enrollment/delivery'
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

    // Get all counterparties with encounters in last 30 days
    const thirtyDaysAgo = new Date()
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)

    const { data: encounters } = await supabase
      .from('counterparty_encounters')
      .select('organization_id, counterparty_fingerprint')
      .gte('last_seen_at', thirtyDaysAgo.toISOString())
      .order('last_seen_at', { ascending: false })

    if (!encounters || encounters.length === 0) {
      return new Response(JSON.stringify({ processed: 0 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    // Group by organization and counterparty
    const uniqueCounterparties = new Map<string, { orgId: string; fingerprint: string }>()
    for (const encounter of encounters) {
      const key = `${encounter.organization_id}:${encounter.counterparty_fingerprint}`
      if (!uniqueCounterparties.has(key)) {
        uniqueCounterparties.set(key, {
          orgId: encounter.organization_id,
          fingerprint: encounter.counterparty_fingerprint,
        })
      }
    }

    let processed = 0
    let packsGenerated = 0
    let packsDelivered = 0

    // Process each counterparty
    for (const { orgId, fingerprint } of uniqueCounterparties.values()) {
      try {
        // Compute readiness
        const readiness = await computeCounterpartyReadiness({
          organizationId: orgId,
          counterpartyFingerprint: fingerprint,
        })

        processed++

        if (readiness.isReady) {
          // Generate pack if not exists
          try {
            await generateEnrollmentPack({
              organizationId: orgId,
              counterpartyFingerprint: fingerprint,
            })
            packsGenerated++
          } catch (error: any) {
            // Pack may already exist
            if (!error.message?.includes('already exists')) {
              console.error(`[Enrollment] Failed to generate pack for ${fingerprint}:`, error)
            }
          }

          // Check for delivery opportunities (get latest irreversible event)
          const { data: latestEvent } = await supabase
            .from('counterparty_encounters')
            .select('execution_event_id')
            .eq('organization_id', orgId)
            .eq('counterparty_fingerprint', fingerprint)
            .order('last_seen_at', { ascending: false })
            .limit(1)
            .maybeSingle()

          if (latestEvent) {
            const shouldDeliver = await shouldDeliverPack({
              organizationId: orgId,
              counterpartyFingerprint: fingerprint,
              executionEventId: latestEvent.execution_event_id,
            })

            if (shouldDeliver) {
              // Delivery will happen via verification page or adapter
              // This cron just marks readiness
              packsDelivered++
            }
          }
        }
      } catch (error) {
        console.error(`[Enrollment] Failed to process ${fingerprint}:`, error)
      }
    }

    return new Response(
      JSON.stringify({
        processed,
        packsGenerated,
        packsDelivered,
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }
    )
  } catch (error: any) {
    console.error('[Enrollment Readiness Cron] Failed:', error)
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }
}
