/**
 * ATTESTATION & ENFORCEMENT LAYER - Public Verification Endpoint
 * 
 * PHASE 2: Public endpoint for verifying attestations (no auth required)
 */

import { NextRequest, NextResponse } from 'next/server'
import { getAttestation, verifyAttestationSignature, getAttestationStatus } from '@/lib/attestation/attestation-model'
import { createClient } from '@/lib/supabase/server'
import { buildRequirementHeaders } from '@/lib/propagation/requirement-signals'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const

export async function GET(
  request: NextRequest,
  { params }: { params: { attestationId: string } }
) {
  try {
    const attestationId = params.attestationId

    // Get attestation
    const attestation = await getAttestation(attestationId)
    if (!attestation) {
      return NextResponse.json(
        { success: false, error: 'Attestation not found' },
        { status: 404 }
      )
    }

    // Verify signature
    const signatureValid = await verifyAttestationSignature(attestation)

    // Get status
    const status = getAttestationStatus(attestation)

    // Get protocol compliance status if protocol exists
    let protocolComplianceStatus: string | null = null
    if (attestation.protocolId) {
      const supabase = await createClient()
      const { data: compliance } = await supabase
        .from('protocol_compliance_reports')
        .select('status')
        .eq('organization_id', attestation.organizationId)
        .eq('protocol_spec_id', attestation.protocolId)
        .single()

      protocolComplianceStatus = compliance?.status || null
    }

    const headers = buildRequirementHeaders({
      recommended: true,
      required: false,
      risk: status === 'valid' ? 'low' : 'medium',
    })
    return NextResponse.json(
      {
        success: true,
        attestation: {
          id: attestation.id,
          statement: attestation.statement,
          subjectType: attestation.subjectType,
          subjectReference: attestation.subjectReference,
          confidenceLevel: attestation.confidenceLevel,
          verificationStrategies: attestation.verificationStrategies,
          evidenceHashes: attestation.evidenceHashes,
          issuedAt: attestation.issuedAt.toISOString(),
          expiresAt: attestation.expiresAt?.toISOString(),
        },
        verification: {
          status: signatureValid ? status : 'invalid_signature',
          signatureValid,
          protocolComplianceStatus,
          timestamp: new Date().toISOString(),
        },
      },
      { headers }
    )
  } catch (error) {
    console.error('Failed to verify attestation:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
