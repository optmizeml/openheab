/**
 * JSON PROOF ENDPOINT — Public Verification
 * 
 * Returns JSON proof document for offline verification.
 */

import { notFound } from 'next/navigation'
import { getExecutionEvent } from '@/lib/anchor/event-identity'
import { createClient } from '@/lib/supabase/server'
import type { OperationalProofData } from '@/lib/verify/render-operational-proof'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const

export const dynamic = 'force-dynamic'
export const revalidate = 300

export async function GET(
  request: Request,
  { params }: { params: Promise<{ executionEventId: string }> }
) {
  const { executionEventId } = await params

  const eventResult = await getExecutionEvent(executionEventId)

  if (!eventResult.exists || !eventResult.event) {
    return notFound()
  }

  const event = eventResult.event
  const supabase = await createClient()

  const proofData: OperationalProofData = {
    event: event as OperationalProofData['event'],
  }

  // Gather additional data
  if (event.settlement_id) {
    const { data: settlement } = await supabase
      .from('settlement_records')
      .select('id, org_a_id, org_b_id, finality_level, settled_at')
      .eq('id', event.settlement_id)
      .single()

    if (settlement) {
      proofData.settlement = settlement as any
    }
  }

  const { data: ledgerEntry } = await supabase
    .from('evidence_ledger')
    .select('record_hash, previous_hash, merkle_root, signature')
    .eq('reference_id', executionEventId)
    .eq('organization_id', event.organization_id)
    .limit(1)
    .maybeSingle()

  if (ledgerEntry) {
    proofData.evidenceLedger = ledgerEntry as any
  }

  return new Response(JSON.stringify(proofData, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=300',
    },
  })
}
