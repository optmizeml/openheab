/**
 * CODC — Cross-Organization Delegated Coordination
 */

export type {
  CoordinationLevel,
  CrossOrgSubjectRow,
  CrossOrgParticipantRow,
  CoordinationDecision,
} from './cross-org-types'

export { computeSubjectHash, computeOrgIdHash } from './subject-hash'
export { evaluateCrossOrgCoordination } from './cross-org-evaluator'
export { recordCrossOrgConflict, recordCrossOrgConfirmation } from './conflict-learning'
