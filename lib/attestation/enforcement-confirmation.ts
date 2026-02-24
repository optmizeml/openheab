/**
 * ATTESTATION & ENFORCEMENT LAYER - Enforcement Confirmations
 * 
 * PHASE 4: Machine-readable confirmations for vendors
 */

import { createClient } from '@/lib/supabase/server'
import { notifyAttestationEvent } from './webhook-delivery'
import type { Attestation } from './attestation-model'

export type ConfirmationType = 
  | 'invoice_received_confirmed'
  | 'renewal_cancelled_confirmed'
  | 'refund_acknowledged'
  | 'ticket_received_confirmed'
  | 'commitment_fulfilled_confirmed'
  | 'guarantee_maintained_confirmed'

/**
 * Create enforcement confirmation
 */
export async function createEnforcementConfirmation(
  organizationId: string,
  attestationId: string,
  confirmation: {
    confirmationType: ConfirmationType
    vendorDomain?: string
    structuredData?: Record<string, any>
    deliveredVia?: 'webhook' | 'email' | 'portal'
  }
): Promise<void> {
  const supabase = await createClient()

  // Create confirmation record
  await supabase
    .from('enforcement_confirmations')
    .insert({
      organization_id: organizationId,
      attestation_id: attestationId,
      confirmation_type: confirmation.confirmationType,
      vendor_domain: confirmation.vendorDomain,
      structured_data: confirmation.structuredData || {},
      delivered_via: confirmation.deliveredVia || 'webhook',
      delivered_at: new Date().toISOString(),
    })

  // Deliver via webhook if applicable
  if (confirmation.deliveredVia === 'webhook' || !confirmation.deliveredVia) {
    await notifyAttestationEvent(organizationId, 'attestation.issued', {
      attestationId,
      confirmationType: confirmation.confirmationType,
      structuredData: confirmation.structuredData,
    })
  }
}

/**
 * Generate structured confirmation from attestation
 */
export function generateStructuredConfirmation(
  attestation: Attestation,
  confirmationType: ConfirmationType
): Record<string, any> {
  const base = {
    attestationId: attestation.id,
    organizationId: attestation.organizationId,
    subjectType: attestation.subjectType,
    subjectReference: attestation.subjectReference,
    statement: attestation.statement,
    confidenceLevel: attestation.confidenceLevel,
    issuedAt: attestation.issuedAt.toISOString(),
    verificationStrategies: attestation.verificationStrategies,
    evidenceHashes: attestation.evidenceHashes,
  }

  // Add type-specific data
  switch (confirmationType) {
    case 'invoice_received_confirmed':
      return {
        ...base,
        type: 'invoice_received',
        invoiceId: attestation.subjectReference,
        verified: true,
      }
    case 'renewal_cancelled_confirmed':
      return {
        ...base,
        type: 'renewal_cancelled',
        renewalId: attestation.subjectReference,
        cancelled: true,
      }
    case 'refund_acknowledged':
      return {
        ...base,
        type: 'refund_acknowledged',
        refundId: attestation.subjectReference,
        acknowledged: true,
      }
    case 'ticket_received_confirmed':
      return {
        ...base,
        type: 'ticket_received',
        ticketId: attestation.subjectReference,
        received: true,
      }
    case 'commitment_fulfilled_confirmed':
      return {
        ...base,
        type: 'commitment_fulfilled',
        commitmentId: attestation.subjectReference,
        fulfilled: true,
      }
    case 'guarantee_maintained_confirmed':
      return {
        ...base,
        type: 'guarantee_maintained',
        guaranteeId: attestation.subjectReference,
        maintained: true,
      }
  }
}
