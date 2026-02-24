/**
 * V13.5 — Share routine as public template. INTERNAL_UI. No PII in response.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { requireOrgMembership } from '@/lib/execution-connectors/auth-helpers'
import {
  compileTemplateFromRoutine,
  ensureTemplateExists,
  recordTemplateEvent,
  incrementTemplateCount,
} from '@/lib/v13_5/routine-template-engine'
import { ensureCreatorCodeRegistered } from '@/lib/v13_6/creator-codes'
import { computeOrgIdHash } from '@/lib/coordination/subject-hash'
import { recordGrowthEvent } from '@/lib/metrics/growth-metrics'
import { assertNoLeak, sanitizeResponse } from '@/lib/v12_3/data-integrity'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; routineId: string }> }
) {
  try {
    const { id: organizationId, routineId } = await params
    await requireOrgMembership(organizationId)
    const supabase = await createClient()
    const service = createServiceClient()

    const { data: routine } = await service
      .from('operator_routines')
      .select('id, routine_type, schedule, timezone, approval_mode')
      .eq('id', routineId)
      .eq('organization_id', organizationId)
      .maybeSingle()

    if (!routine) {
      return NextResponse.json({ error: 'Routine not found' }, { status: 404 })
    }

    const def = compileTemplateFromRoutine(routine as { id: string; routine_type: string; schedule: string; timezone: string; approval_mode: string })
    const orgHash = computeOrgIdHash(organizationId)
    const creatorCode = await ensureCreatorCodeRegistered(supabase, organizationId)
    const templateCode = await ensureTemplateExists(service, def, orgHash, creatorCode)
    await recordTemplateEvent(service, templateCode, 'copied')
    await incrementTemplateCount(service, templateCode, 'share_count')
    await recordGrowthEvent(service, organizationId, 'routine_template_shared').catch(() => {})

    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000')
    const shareUrl = `${baseUrl}/public/routine/${templateCode}?by=${creatorCode}`

    const payload = sanitizeResponse({ template_code: templateCode, share_url: shareUrl })
    assertNoLeak(payload)
    return NextResponse.json(payload)
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Share failed'
    if (message.includes('Unauthorized') || message.includes('Not authorized')) {
      return NextResponse.json({ error: message }, { status: 403 })
    }
    return NextResponse.json({ error: 'Share failed' }, { status: 500 })
  }
}
