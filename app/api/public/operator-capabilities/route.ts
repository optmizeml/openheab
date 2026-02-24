/**
 * ExecutionOS v3.1 — Operator capabilities. EVIDENCE_INFRA. No auth. Neutral operator fabric.
 */

import { NextResponse } from 'next/server'
import { ACTION_FAMILIES } from '@/lib/coordination/action-family'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const
export const dynamic = 'force-dynamic'

const SUPPORTED_INTENT_TYPES = ['maintain', 'complete', 'monitor', 'guard', 'optimize'] as const

export async function GET() {
  return NextResponse.json({
    supported_intent_types: [...SUPPORTED_INTENT_TYPES],
    supported_action_families: [...ACTION_FAMILIES],
    operator_version: '3.3',
    standard_version: '2.5',
    life_area_support: true,
    action_family_authority: true,
  })
}
