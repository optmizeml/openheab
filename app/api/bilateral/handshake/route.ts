/**
 * BILATERAL TRUST NETWORK — SECTION 5: Operational handshake
 * POST /api/bilateral/handshake — org_a, org_b, subject_type → creates link and shared verification channel.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createCounterpartyLink, addSharedSubject } from '@/lib/bilateral/counterparty-links'
import type { RelationshipType, TrustMode, SubjectType } from '@/lib/bilateral/types'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

const VALID_SUBJECT_TYPES: SubjectType[] = [
  'invoice',
  'subscription',
  'refund',
  'contract',
  'account_status',
  'service_access',
]
const VALID_RELATIONSHIPS: RelationshipType[] = ['vendor', 'customer', 'partner', 'platform']
const VALID_TRUST_MODES: TrustMode[] = ['observe', 'assist', 'enforce']

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const {
      org_a: orgA,
      org_b: orgB,
      subject_type: subjectType,
      relationship_type: relationshipType,
      trust_mode: trustMode,
      subject_fingerprint: subjectFingerprint,
    } = body

    if (!orgA || !orgB) {
      return NextResponse.json(
        { error: 'org_a and org_b required' },
        { status: 400 }
      )
    }

    if (
      subjectType &&
      !VALID_SUBJECT_TYPES.includes(subjectType)
    ) {
      return NextResponse.json(
        { error: 'Invalid subject_type', allowed: VALID_SUBJECT_TYPES },
        { status: 400 }
      )
    }

    const rel = relationshipType && VALID_RELATIONSHIPS.includes(relationshipType)
      ? relationshipType
      : 'partner'
    const trust = trustMode && VALID_TRUST_MODES.includes(trustMode)
      ? trustMode
      : 'observe'

    const link = await createCounterpartyLink(orgA, orgB, rel, trust)

    const shared: { subjectType?: SubjectType; subjectFingerprint?: string }[] = []
    if (subjectType && subjectFingerprint) {
      await addSharedSubject(link.id, subjectType, subjectFingerprint)
      shared.push({ subjectType, subjectFingerprint })
    } else if (subjectType) {
      await addSharedSubject(link.id, subjectType, `link-${link.id}`)
      shared.push({ subjectType, subjectFingerprint: `link-${link.id}` })
    }

    return NextResponse.json({
      link_id: link.id,
      org_a_id: link.orgAId,
      org_b_id: link.orgBId,
      relationship_type: link.relationshipType,
      trust_mode: link.trustMode,
      shared_subjects: shared,
      message: 'Counterparty link and shared verification channel established.',
    })
  } catch (e) {
    console.error('Bilateral handshake failed:', e)
    return NextResponse.json(
      { error: 'Handshake failed', message: (e as Error).message },
      { status: 500 }
    )
  }
}
