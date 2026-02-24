/**
 * Get incident page by run ID. Returns OperationalState.
 */

import { NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ runId: string }> }
) {
  const { runId } = await params
  const supabase = await createClient()

  const { data: incident } = await supabase
    .from('incident_pages')
    .select('id, public_token, generalized_description, prevented_category')
    .eq('run_id', runId)
    .single()

  if (!incident) {
    return respondError('Incident not found', 404)
  }

  return respond(
    buildState({
      subject: { type: 'incident', fingerprint: runId },
      state: 'available',
      proof: {
        chain_proof: {
          incident: {
            id: incident.id,
            publicToken: incident.public_token,
            generalizedDescription: incident.generalized_description,
            preventedCategory: incident.prevented_category,
          },
        },
      },
    })
  )
}
