/**
 * CPG — Causal Proof Graph. Deterministic cause inference from finalized state.
 */

export { inferRelation, RELATION_RULES } from './relation-rules'
export type { CausalEventLike } from './relation-rules'
export {
  recordCausalEvent,
  getCausalChain,
  invalidateCausalLink,
  invalidateCausalLinksForEvent,
} from './engine'
export type { CanonicalEventInput } from './engine'
