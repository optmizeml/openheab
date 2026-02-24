/**
 * RRL — External audit verification. Public endpoint: verify ledger entry by id.
 * Returns hash integrity, chain validity, signature validity, evidence summary.
 */

import { NextRequest, NextResponse } from 'next/server'
import { verifyLedgerChain } from '@/lib/rrl/evidence-ledger'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const

export async function GET(request: NextRequest) {
  const ledgerEntryId = request.nextUrl.searchParams.get('ledger_entry_id')
  if (!ledgerEntryId) {
    return NextResponse.json(
      { error: 'Missing ledger_entry_id', required: 'ledger_entry_id query parameter' },
      { status: 400 }
    )
  }

  try {
    const result = await verifyLedgerChain(ledgerEntryId)
    return NextResponse.json({
      ledger_entry_id: ledgerEntryId,
      hash_integrity: result.hashIntegrity,
      chain_valid: result.chainValid,
      signature_valid: result.signatureValid,
      valid: result.valid,
      evidence_summary: result.evidenceSummary,
    })
  } catch (e) {
    console.error('[RRL] verify-ledger failed', e)
    return NextResponse.json(
      { error: 'Verification failed', message: (e as Error).message },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  let body: { ledger_entry_id?: string } = {}
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }
  const ledgerEntryId = body.ledger_entry_id ?? request.nextUrl.searchParams.get('ledger_entry_id')
  if (!ledgerEntryId) {
    return NextResponse.json(
      { error: 'Missing ledger_entry_id', provide: 'query ?ledger_entry_id= or body { ledger_entry_id }' },
      { status: 400 }
    )
  }

  try {
    const result = await verifyLedgerChain(ledgerEntryId)
    return NextResponse.json({
      ledger_entry_id: ledgerEntryId,
      hash_integrity: result.hashIntegrity,
      chain_valid: result.chainValid,
      signature_valid: result.signatureValid,
      valid: result.valid,
      evidence_summary: result.evidenceSummary,
    })
  } catch (e) {
    console.error('[RRL] verify-ledger failed', e)
    return NextResponse.json(
      { error: 'Verification failed', message: (e as Error).message },
      { status: 500 }
    )
  }
}
