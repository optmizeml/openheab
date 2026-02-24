/**
 * STANDARD INTERFACE LAYER — Deterministic Replay
 * GET /state/replay?organization_id=...&from=timestamp&subject_type=...&subject_fingerprint=...
 * Any system can rebuild its database from scratch using only ExecutionOS events.
 * Enables migrations, audit rebuild, cold start sync, regulatory reconstruction.
 */

import { NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getStateReplay } from '@/lib/standard/state-primitive'
import { respondArray, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return respondError('Unauthorized', 401)
    }

    const searchParams = request.nextUrl.searchParams
    const organizationId = searchParams.get('organization_id')
    const fromParam = searchParams.get('from')
    const subjectType = searchParams.get('subject_type') ?? undefined
    const subjectFingerprint = searchParams.get('subject_fingerprint') ?? undefined

    if (!organizationId || !fromParam) {
      return respondError('Missing required parameters', 400)
    }

    // Parse from timestamp
    let fromTimestamp: Date
    try {
      fromTimestamp = new Date(fromParam)
      if (isNaN(fromTimestamp.getTime())) {
        throw new Error('Invalid timestamp')
      }
    } catch {
      return respondError('Invalid from timestamp format', 400)
    }

    // Get replay events (already OperationalState[])
    const states = await getStateReplay({
      organizationId,
      fromTimestamp,
      subjectType,
      subjectFingerprint,
    })

    return respondArray(states)
  } catch (e) {
    console.error('[State Replay] Failed:', e)
    return respondError((e as Error).message, 500)
  }
}
