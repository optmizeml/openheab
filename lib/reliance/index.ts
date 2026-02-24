/**
 * OLT — Operational Liability Transfer. Reliance signals only; never forces reliance.
 */

export {
  computeReliabilityScore,
  computeRelianceLevel,
  RELIANCE_GUIDANCE,
  type RelianceLevel,
} from './reliability-score'
export {
  recordConfirmation,
  recordConflict,
  getRelianceForSubject,
  type RelianceSubjectRow,
} from './engine'
export { getEffectiveRelianceLevel, type RelianceRow } from './safeguards'
