/**
 * ExecutionOS v3.1 — Skill suggestions. Pending candidates from pattern observer. No PII.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { respondError } from '@/lib/protocol/respond'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return respondError('Unauthorized', 401)
    }

    const { id: organizationId } = await params
    const { data: member } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('organization_id', organizationId)
      .eq('user_id', user.id)
      .maybeSingle()

    if (!member) {
      return respondError('Organization not found or access denied', 403)
    }

    const service = createServiceClient()
    const { data: rows } = await service
      .from('skill_suggestions')
      .select('id, subject_type, action_family, samples, conflicts, status')
      .eq('organization_id', organizationId)
      .eq('status', 'pending')
      .order('updated_at', { ascending: false })

    const list = (rows ?? []).map((r: { id: string; subject_type: string; action_family: string; samples: number; conflicts: number }) => ({
      skill_id: r.id,
      description: `Same action pattern (${r.action_family}) for subject.`,
      samples: r.samples,
      confidence: r.samples > 0 ? Math.max(0, Math.min(1, 1 - r.conflicts / r.samples)) : 0,
    }))

    return NextResponse.json(list)
  } catch (e) {
    console.error('[SkillSuggestions]', e)
    return NextResponse.json({ error: 'Skill suggestions unavailable' }, { status: 500 })
  }
}
