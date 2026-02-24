/**
 * ZERO-TOUCH HARDENING — CRON: Session Renewal with locking
 * Process N schedules per tick. Acquire presence lock to avoid double renewal.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { refreshSessionProactively } from '@/lib/autonomous/session-renewal'
import { acquirePresenceLock, releasePresenceLock } from '@/lib/autonomous/presence-locks'
import type { IdentityPresence } from '@/lib/autonomous/types'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

const N_PER_TICK = 20

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const supabase = await createClient()
    const now = new Date()

    const { data: schedules } = await supabase
      .from('session_renewal_schedules')
      .select('id, presence_id, next_run_at, renewal_window_end, status')
      .eq('status', 'pending')
      .lte('next_run_at', now.toISOString())
      .limit(N_PER_TICK)

    const results = { processed: 0, renewed: 0, skipped: 0, errors: [] as string[] }

    for (const schedule of schedules ?? []) {
      const presenceId = (schedule as any).presence_id
      const runId = `cron-${(schedule as any).id}`
      const acquired = await acquirePresenceLock(presenceId, runId)
      if (!acquired) {
        results.skipped++
        continue
      }
      results.processed++
      try {
        const { data: presence } = await supabase
          .from('identity_presences')
          .select('*')
          .eq('id', presenceId)
          .single()

        if (!presence) {
          await releasePresenceLock(presenceId, runId)
          results.errors.push(`Presence ${presenceId} not found`)
          continue
        }

        const mappedPresence: IdentityPresence = {
          id: presence.id,
          userId: presence.user_id,
          authFamilyKey: presence.auth_family_key,
          primaryDomain: presence.primary_domain,
          trustLevel: presence.trust_level,
          lastValidatedAt: new Date(presence.last_validated_at),
          lastChallengeAt: presence.last_challenge_at ? new Date(presence.last_challenge_at) : undefined,
          continuityScore: parseFloat(presence.continuity_score ?? 0),
          expectedReauthWindowHours: presence.expected_reauth_window_hours,
          riskState: presence.risk_state,
          createdAt: new Date(presence.created_at),
          updatedAt: new Date(presence.updated_at),
        }

        const renewed = await refreshSessionProactively(mappedPresence, runId)
        if (renewed) results.renewed++
      } catch (e: any) {
        results.errors.push(`Presence ${presenceId}: ${e.message}`)
      } finally {
        await releasePresenceLock(presenceId, runId)
      }
    }

    return NextResponse.json({
      success: true,
      processed: results.processed,
      renewed: results.renewed,
      skipped: results.skipped,
      errors: results.errors,
    })
  } catch (error) {
    console.error('Session renewal CRON failed:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
