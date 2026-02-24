/**
 * PUBLIC RECEIPT VERIFICATION — Evidence Infrastructure
 * 
 * POST /api/verify/receipt
 * 
 * Validates receipt artifact hash and optional signature.
 * Public endpoint (no auth required).
 * 
 * This is evidence infrastructure, not coordination protocol.
 * Allowlisted in protocol lint.
 */

import { NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  canonicalizeJson,
  computeArtifactHashCanonical,
  verifyReceiptSignature,
  type ReceiptArtifactCanonical,
} from '@/lib/oom/receipt-artifact'
import { recordCounterpartyEncounter, deriveCounterpartyFingerprint } from '@/lib/enrollment/encounter-tracking'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'
import {
  PROTOCOL_VERSION,
  PROTOCOL_SEMANTICS,
  PROTOCOL_STABILITY,
  PROTOCOL_VERSION_HEADER,
  PROTOCOL_SEMANTICS_HEADER,
  PROTOCOL_STABILITY_HEADER,
} from '@/lib/protocol/version'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()

    // Track counterparty encounter (best-effort)
    try {
      const referrer = request.headers.get('referer')
      const counterpartyFingerprint = deriveCounterpartyFingerprint({
        referrerDomain: referrer ? new URL(referrer).hostname : undefined,
      })

      // Extract organization_id from artifact if available
      const artifact = body.artifact_canonical as ReceiptArtifactCanonical
      if (artifact?.proof?.execution_event_id) {
        const supabase = await createClient()
        const { data: event } = await supabase
          .from('execution_events')
          .select('organization_id')
          .eq('execution_event_id', artifact.proof.execution_event_id)
          .single()

        if (event) {
          await recordCounterpartyEncounter({
            organizationId: event.organization_id,
            counterpartyFingerprint,
            executionEventId: artifact.proof.execution_event_id,
            encounterType: 'receipt_verified',
          })
        }
      }
    } catch {
      // Tracking is best-effort, don't fail verification
    }

    const {
      artifact_canonical,
      artifact_hash,
      signature,
    }: {
      artifact_canonical: ReceiptArtifactCanonical
      artifact_hash: string
      signature?: {
        alg: string
        sig: string
        nonce: string
        ts: string
      }
    } = body

    if (!artifact_canonical || !artifact_hash) {
      return new Response(
        JSON.stringify({
          valid: false,
          hash_valid: false,
          signature_valid: false,
          reason: 'Missing artifact_canonical or artifact_hash',
        }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }
      )
    }

    // Validate hash
    const computedHash = computeArtifactHashCanonical(artifact_canonical)
    const hashValid = computedHash === artifact_hash

    // Validate signature if present
    let signatureValid = false
    if (signature && hashValid) {
      signatureValid = await verifyReceiptSignature(artifact_hash, signature)
    } else if (signature) {
      // Signature provided but hash invalid
      signatureValid = false
    } else {
      // No signature provided
      signatureValid = true // Consider unsigned receipts valid if hash is valid
    }

    const valid = hashValid && (signatureValid || !signature)

    return new Response(
      JSON.stringify({
        valid,
        hash_valid: hashValid,
        signature_valid: signature ? signatureValid : null,
        reason: valid
          ? undefined
          : !hashValid
            ? 'Hash mismatch'
            : !signatureValid
              ? 'Signature invalid'
              : 'Unknown error',
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=300',
          [PROTOCOL_VERSION_HEADER]: PROTOCOL_VERSION,
          [PROTOCOL_SEMANTICS_HEADER]: PROTOCOL_SEMANTICS,
          [PROTOCOL_STABILITY_HEADER]: PROTOCOL_STABILITY,
        },
      }
    )
  } catch (error: any) {
    return new Response(
      JSON.stringify({
        valid: false,
        hash_valid: false,
        signature_valid: false,
        reason: error.message || 'Invalid request',
      }),
      {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      }
    )
  }
}
