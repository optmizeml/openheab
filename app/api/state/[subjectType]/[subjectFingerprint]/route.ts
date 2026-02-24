/**
 * STANDARD INTERFACE LAYER — Canonical State Endpoint
 * GET /state/:subjectType/:subjectFingerprint
 * Returns current OperationalState for subject.
 * External systems mirror this state locally.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { buildOperationalState } from '@/lib/standard/state-primitive'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS: RouteClassification = 'EXTERNAL_PROTOCOL'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ subjectType: string; subjectFingerprint: string }> }
) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { subjectType, subjectFingerprint } = await params
    const searchParams = request.nextUrl.searchParams
    const organizationId = searchParams.get('organization_id')

    if (!organizationId) {
      return NextResponse.json({ error: 'Missing organization_id' }, { status: 400 })
    }

    const state = await buildOperationalState({
      organizationId,
      subjectType,
      subjectFingerprint,
    })

    if (!state) {
      return NextResponse.json(
        {
          error: 'State not found',
          message: 'No authoritative state exists for this subject',
        },
        { status: 404 }
      )
    }

    // SECTION 4: Passive mode recommendation header
    const externalSystem = searchParams.get('external_system')
    let passiveModeHeader = 'false'
    if (externalSystem && organizationId) {
      try {
        const { checkPassiveModeRecommendation, getPassiveModeHeader } = await import('@/lib/standard/passive-mode-autoconfig')
        const recommendation = await checkPassiveModeRecommendation({
          organizationId,
          externalSystem,
        })
        passiveModeHeader = getPassiveModeHeader(recommendation)
      } catch (e) {
        console.warn('[State] Failed to check passive mode recommendation', e)
      }
    }

    // ORIGINATION CONTROL: Include canonical status in response
    return NextResponse.json(state, {
      headers: {
        'X-ExecutionOS-Canonical': state.canonical ? 'true' : 'false', // SECTION 4: Canonical enforcement header
        'X-ExecutionOS-Recommend-Passive': passiveModeHeader, // SECTION 4: Passive mode autoconfig
      },
    })
  } catch (e) {
    console.error('[State] Get failed:', e)
    return NextResponse.json(
      { error: 'State query failed', message: (e as Error).message },
      { status: 500 }
    )
  }
}
