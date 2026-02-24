/**
 * PHASE 1: Get incident page data. Returns OperationalState.
 */

import { NextRequest } from 'next/server'
import { getIncidentPageByToken } from '@/lib/distribution/incident-pages'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params
  const incident = await getIncidentPageByToken(token)

  if (!incident) {
    return respondError('Incident not found', 404)
  }

  return respond(
    buildState({
      subject: { type: 'incident', fingerprint: token },
      state: 'available',
      proof: {
        chain_proof: {
          incident: {
            id: incident.id,
            generalizedDescription: incident.generalizedDescription,
            preventedCategory: incident.preventedCategory,
            proofType: incident.proofType,
            createdAt: incident.createdAt,
          },
        },
      },
    })
  )
}
