/**
 * Task intake — INTERNAL_UI. Creates task, runs deterministic planner, returns approval_id when created.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { createHash } from 'crypto'
import { compileTaskToIntent } from '@/lib/intents/compiler'
import { planTaskExecution } from '@/lib/tasks/task-planner'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

function hashInput(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 32)
}

/** Derive subject from machine reference executionos://ref/ or /api/public/clearing/ ID */
function parseSubjectFromInput(text: string): { subject_type: string; subject_fingerprint: string } | null {
  const trimmed = (text || '').trim()
  const refMatch = trimmed.match(/executionos:\/\/ref\/([a-zA-Z0-9_-]+)/)
  if (refMatch) {
    return { subject_type: 'execution_reference', subject_fingerprint: refMatch[1]! }
  }
  const clearingMatch = trimmed.match(/\/api\/public\/clearing\/([a-zA-Z0-9_-]+)/)
  if (clearingMatch) {
    return { subject_type: 'execution_reference', subject_fingerprint: clearingMatch[1]! }
  }
  return null
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({})) as {
      text?: string
      privacy_mode?: 'strict' | 'standard'
      preferred_systems?: string[]
      urgency?: 'low' | 'normal'
    }
    const text = typeof body.text === 'string' ? body.text.trim() : ''
    const privacy_mode = body.privacy_mode === 'standard' ? 'standard' : 'strict'

    if (!text) {
      return NextResponse.json({ error: 'text required' }, { status: 400 })
    }

    const subject = parseSubjectFromInput(text)

    const { data: member } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle()
    const organization_id = (member as { organization_id?: string } | null)?.organization_id
    if (!organization_id) {
      return NextResponse.json({ error: 'No organization' }, { status: 403 })
    }

    const input_hash = privacy_mode === 'strict' ? hashInput(text) : null
    const service = createServiceClient()

    let suggested_match = false
    if (input_hash) {
      const thirtyDaysAgo = new Date()
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
      const { data: prior } = await service
        .from('task_requests')
        .select('id')
        .eq('organization_id', organization_id)
        .eq('input_hash', input_hash)
        .gte('created_at', thirtyDaysAgo.toISOString())
        .limit(1)
      suggested_match = Array.isArray(prior) && prior.length > 0
    }

    const { data: row, error } = await service
      .from('task_requests')
      .insert({
        organization_id,
        status: 'queued',
        input_hash,
        extracted_subject_type: subject?.subject_type ?? null,
        extracted_subject_fingerprint: subject?.subject_fingerprint ?? null,
        desired_outcome: null,
        plan_summary: null,
        explanation: null,
        privacy_mode,
        suggested_match,
      })
      .select('id, organization_id, status, extracted_subject_type, extracted_subject_fingerprint, plan_summary, explanation')
      .single()

    if (error) {
      return NextResponse.json({ error: 'Failed to create task' }, { status: 500 })
    }

    const compiled = compileTaskToIntent(text, { organizationId: organization_id })

    const { count: activeIntentCount } = await service
      .from('intents')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organization_id)
      .eq('authority_granted', true)
      .eq('active', true)
    const { data: conn } = await service
      .from('org_connections')
      .select('id')
      .eq('organization_id', organization_id)
      .eq('status', 'active')
      .limit(1)
      .maybeSingle()

    const planResult = await planTaskExecution(service, {
      task: row as {
        id: string
        organization_id: string
        status: string
        extracted_subject_type?: string | null
        extracted_subject_fingerprint?: string | null
        plan_summary?: string | null
        explanation?: Record<string, unknown> | null
      },
      compiledIntent: compiled,
      orgState: {
        activeIntentCount: activeIntentCount ?? 0,
        hasConnectors: !!conn,
      },
    })

    const next_step =
      planResult.status === 'needs_user_action'
        ? 'Open Action required to connect or specify reference.'
        : planResult.status === 'planned'
          ? 'Open Action required to allow operator.'
          : 'Queued.'

    const payload: Record<string, unknown> = {
      task_id: (row as { id: string }).id,
      status: planResult.status,
      next_step,
      suggested_match,
    }
    if (planResult.approval_id) payload.approval_id = planResult.approval_id
    if (planResult.intent_id) payload.intent_id = planResult.intent_id
    return NextResponse.json(payload)
  } catch (e) {
    console.error('[Tasks]', e)
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}
