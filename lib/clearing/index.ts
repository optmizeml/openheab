/**
 * ExecutionOS v2 — Inter-Company Clearing Layer. Unified exports.
 */

export {
  getSubjectProfile,
  type SubjectProfile,
  type SubjectProfileType,
} from './subject-profiles'
export {
  getSubjectDrift,
  computeDriftStatus,
  type DriftStatus,
  type SubjectDrift,
} from './drift-detection'
export { computeWeightedReliabilityScore } from './economic-weight'
export { getCausalChainHash } from './causal-hash'
