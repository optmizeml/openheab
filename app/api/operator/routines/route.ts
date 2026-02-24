/**
 * V13.4 — Create routine from natural language. INTERNAL_UI. No plan/steps in response.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { compileRoutineCommand } from '@/lib/v13_4/routine-compiler'
import { createApprovalRequest } from '@/lib/operator/approvals'
import { computeSubjectHash } from '@/lib/coordination/subject-hash'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const { data: member } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle()
    const organizationId = (member as { organization_id?: string } | null)?.organization_id
    if (!organizationId) return NextResponse.json({ error: 'No organization' }, { status: 403 })

    const body = (await request.json().catch(() => ({}))) as { text?: string }
    const text = typeof body.text === 'string' ? body.text.trim() : ''
    if (!text) return NextResponse.json({ error: 'text required' }, { status: 400 })

    const compiled = compileRoutineCommand(text, { organizationId })
    const service = createServiceClient()
    const subjectHash = computeSubjectHash(compiled.subject_type, compiled.subject_fingerprint)

    if (compiled.requires_input && compiled.clarification_questions.length > 0) {
      const { id: approvalId } = await createApprovalRequest(service, {
        organization_id: organizationId,
        subject_type: 'routine_clarify',
        subject_fingerprint: compiled.subject_fingerprint,
        subject_hash: subjectHash,
        approval_type: 'clarify_routine',
        requested_action_family: 'routine',
        reason_code: 'routine_needs_schedule',
        reason_statement: compiled.clarification_questions[0] ?? 'Set a schedule.',
        explanation: {
          what: 'Set a schedule',
          why: 'Pick when this should run.',
          next: 'Answer to continue.',
          responsibility: 'User',
        },
      })
      return NextResponse.json({
        status: 'needs_user_action',
        approval_id: approvalId,
      })
    }

    const now = new Date().toISOString()
    const { computeNextRunAt } = await import('@/lib/v13_4/routine-compiler')
    const nextRun = computeNextRunAt(compiled.schedule, new Date())

    const { data: routineRow, error: insertErr } = await service
      .from('operator_routines')
      .insert({
        organization_id: organizationId,
        routine_type: compiled.routine_type,
        subject_type: compiled.subject_type,
        subject_fingerprint: compiled.subject_fingerprint,
        subject_hash: subjectHash,
        schedule: compiled.schedule,
        timezone: compiled.timezone_guess,
        approval_mode: compiled.approval_mode,
        active: false,
        next_run_at: nextRun.toISOString(),
        updated_at: now,
      })
      .select('id')
      .single()

    if (insertErr || !routineRow) {
      return NextResponse.json({ error: 'Failed to create routine' }, { status: 500 })
    }

    const routineId = (routineRow as { id: string }).id
    const { id: approvalId } = await createApprovalRequest(service, {
      organization_id: organizationId,
      subject_type: 'routine',
      subject_fingerprint: compiled.subject_fingerprint,
      subject_hash: subjectHash,
      approval_type: 'enable_routine',
      requested_action_family: 'routine',
      reason_code: 'enable_routine',
      reason_statement: "I'll check and handle this on schedule.",
      explanation: {
        what: 'Turn on daily inbox clean',
        why: "I'll check and handle this on schedule.",
        next: 'Tap to activate.',
        responsibility: 'User',
        routine_id: routineId,
      },
    })

    return NextResponse.json({
      status: 'awaiting_approval',
      routine_id: routineId,
      approval_id: approvalId,
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Failed'
    if (msg.includes('Unauthorized') || msg.includes('Not authorized')) {
      return NextResponse.json({ error: msg }, { status: 403 })
    }
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}
