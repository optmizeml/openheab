/**
 * Phase 33 — Declare operational intent (org-scoped).
 * POST: create intent. GET: list pending intents (optional).
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireOrgMembership, errorResponse } from '@/lib/execution-connectors/auth-helpers'
import { createOperationalIntent } from '@/lib/intent/resolution-engine'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: organizationId } = await params
    await requireOrgMembership(organizationId)
    const body = await request.json().catch(() => ({}))
    const {
      subject_type: subjectType,
      subject_fingerprint: subjectFingerprint,
      desired_state: desiredState,
      expires_at: expiresAt,
      created_via: createdVia,
      counterparty_fingerprint: counterpartyFingerprint,
    } = body as {
      subject_type?: string
      subject_fingerprint?: string
      desired_state?: string
      expires_at?: string | null
      created_via?: 'api' | 'sidecar' | 'connector' | 'runtime'
      counterparty_fingerprint?: string | null
    }
    if (!subjectType || !subjectFingerprint || !desiredState) {
      return NextResponse.json(
        { error: 'Missing subject_type, subject_fingerprint, or desired_state' },
        { status: 400 }
      )
    }
    const via = createdVia ?? 'api'
    if (!['api', 'sidecar', 'connector', 'runtime'].includes(via)) {
      return NextResponse.json({ error: 'Invalid created_via' }, { status: 400 })
    }
    const supabase = await createClient()
    const { id } = await createOperationalIntent(supabase, {
      organizationId,
      subjectType,
      subjectFingerprint,
      desiredState,
      expiresAt: expiresAt ?? null,
      createdVia: via,
      counterpartyFingerprint: counterpartyFingerprint ?? null,
    })
    return NextResponse.json({ id, status: 'pending' })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Error'
    if (message.includes('Unauthorized') || message.includes('Not authorized')) {
      return errorResponse(message, 401)
    }
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
