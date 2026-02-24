/**
 * ExecutionOS v3.1 — Approve skill suggestion. Bind to operator_skills; set intent approval_mode auto when safe.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { respondError } from '@/lib/protocol/respond'
import { tryCompileSkill, upsertCompiledSkill } from '@/lib/skills/skill-compiler'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return respondError('Unauthorized', 401)
    }

    const { id: suggestionId } = await params
    if (!suggestionId) {
      return NextResponse.json({ error: 'Missing skill suggestion id' }, { status: 400 })
    }

    const service = createServiceClient()
    const { data: suggestion, error: fetchErr } = await service
      .from('skill_suggestions')
      .select('id, organization_id, subject_hash, subject_type, subject_fingerprint, action_family, samples, conflicts')
      .eq('id', suggestionId)
      .eq('status', 'pending')
      .single()

    if (fetchErr || !suggestion) {
      return NextResponse.json({ error: 'Suggestion not found or already approved' }, { status: 404 })
    }

    const orgId = (suggestion as { organization_id: string }).organization_id
    const { data: member } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('organization_id', orgId)
      .eq('user_id', user.id)
      .maybeSingle()

    if (!member) {
      return respondError('Organization not found or access denied', 403)
    }

    const row = suggestion as {
      subject_hash: string
      subject_type: string
      subject_fingerprint: string
      action_family: string
      samples: number
      conflicts: number
    }
    const compiled = await tryCompileSkill(
      service,
      orgId,
      row.subject_hash,
      row.subject_type,
      row.subject_fingerprint
    )
    const skillPayload = compiled ?? {
      subject_type: row.subject_type,
      trigger_state: `subject:${row.subject_type}`,
      desired_state: 'aligned',
      preferred_planes: ['connectors', 'sidecar', 'runtime_node'],
      allowed_action_keys: ['update_state', 'repair_drift'],
      action_family: row.action_family,
      safety_requirements: { non_destructive_only: true, min_reliance: 'reliable' },
      confidence: row.samples > 0 ? 1 - row.conflicts / row.samples : 0.5,
      samples: row.samples,
    }
    const skillId = await upsertCompiledSkill(service, orgId, skillPayload)

    await service
      .from('skill_suggestions')
      .update({ status: 'approved', updated_at: new Date().toISOString() })
      .eq('id', suggestionId)

    const body = await request.json().catch(() => ({})) as { intent_id?: string }
    if (body.intent_id && skillId) {
      await service
        .from('intents')
        .update({ approval_mode: 'auto', updated_at: new Date().toISOString() })
        .eq('id', body.intent_id)
        .eq('organization_id', orgId)
    }

    return NextResponse.json({ ok: true, skill_id: skillId })
  } catch (e) {
    console.error('[SkillsApprove]', e)
    return NextResponse.json({ error: 'Approval failed' }, { status: 500 })
  }
}
