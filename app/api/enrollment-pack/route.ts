/**
 * ECOSYSTEM CONVERGENCE LAYER — Enrollment Pack Endpoint
 * GET /api/enrollment-pack?org=&counterparty=
 * Returns counterparty enrollment pack (one-click onboarding document).
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { generateEnrollmentPack, shouldGenerateEnrollmentPack } from '@/lib/convergence/enrollment-pack'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const searchParams = request.nextUrl.searchParams
    const organizationId = searchParams.get('org')
    const counterpartyOrgId = searchParams.get('counterparty')

    if (!organizationId || !counterpartyOrgId) {
      return NextResponse.json(
        {
          error: 'Missing required parameters',
          required: ['org', 'counterparty'],
        },
        { status: 400 }
      )
    }

    // Check if pack already exists
    const { data: existing } = await supabase
      .from('enrollment_packs')
      .select('payload_json')
      .eq('organization_id', organizationId)
      .eq('counterparty_org_id', counterpartyOrgId)
      .single()

    if (existing) {
      return NextResponse.json((existing as any).payload_json)
    }

    // Check if should generate
    const shouldGenerate = await shouldGenerateEnrollmentPack({
      organizationId,
      counterpartyOrgId,
    })

    if (!shouldGenerate) {
      return NextResponse.json(
        {
          error: 'Enrollment pack not yet available',
          message: 'Counterparty relationship has not reached threshold (connected participation, 10+ irreversible settlements, <1% contradiction rate)',
        },
        { status: 404 }
      )
    }

    // Generate pack
    const pack = await generateEnrollmentPack({
      organizationId,
      counterpartyOrgId,
    })

    return NextResponse.json(pack)
  } catch (e) {
    console.error('[Enrollment Pack] Failed:', e)
    return NextResponse.json(
      {
        error: 'Enrollment pack generation failed',
        message: (e as Error).message,
      },
      { status: 500 }
    )
  }
}
