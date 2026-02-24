/**
 * CODC — Subject hash computation (no PII)
 */

import { createHash } from 'crypto'

/**
 * Compute subject hash: sha256(subject_type + subject_fingerprint)
 */
export function computeSubjectHash(subjectType: string, subjectFingerprint: string): string {
  return createHash('sha256').update(`${subjectType}|${subjectFingerprint}`).digest('hex')
}

/**
 * Compute organization ID hash: sha256(organization_id)
 */
export function computeOrgIdHash(organizationId: string): string {
  return createHash('sha256').update(`org|${organizationId}`).digest('hex')
}
