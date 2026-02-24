/**
 * DEFAULT DEPENDENCE LAYER — Behavior headers on authority and settlement responses.
 * X-ExecutionOS-Present: true | false
 * X-ExecutionOS-Preferred: true | false
 * X-ExecutionOS-Settlement-Finality: soft | firm | irreversible
 * External systems branch behavior automatically (skip manual review / require verification).
 */

export const DDL_HEADER_KEYS = {
  present: 'X-ExecutionOS-Present',
  preferred: 'X-ExecutionOS-Preferred',
  settlementFinality: 'X-ExecutionOS-Settlement-Finality',
  /** When action conflicts with authoritative state: recommend block or reversal. */
  conflict: 'X-ExecutionOS-Operational-Conflict',
  conflictRecommendation: 'X-ExecutionOS-Conflict-Recommendation',
  /** SECTION 2: Skip execution contract - if true, external system must not execute */
  skipExecution: 'X-ExecutionOS-Skip-Execution',
  /** SECTION 5: Adaptive authority stage */
  authorityStage: 'X-ExecutionOS-Authority-Stage',
  /** RELIANCE MANDATE: Counterfactual liability signal */
  relianceRisk: 'X-ExecutionOS-Reliance-Risk',
  /** ORIGINATION CONTROL: Canonical enforcement */
  canonical: 'X-ExecutionOS-Canonical',
  /** EXPECTATION ENGINE: Preparation window signal */
  preparationWindow: 'X-ExecutionOS-Preparation-Window',
} as const

export type SettlementFinality = 'soft' | 'firm' | 'irreversible'
export type AuthorityStage = 'advisory' | 'blocking' | 'native'

export function buildDDLHeaders(props: {
  present?: boolean
  preferred?: boolean
  settlementFinality?: SettlementFinality | null
  operationalConflict?: boolean
  conflictRecommendation?: 'block' | 'reversal' | null
  /** SECTION 1: Assumed state - true when irreversible settlement */
  assumedState?: boolean
  /** SECTION 2: Skip execution - true when assumed_state = true */
  skipExecution?: boolean
  /** SECTION 5: Authority stage */
  authorityStage?: AuthorityStage
  /** RELIANCE MANDATE: Reliance risk (0-3) */
  relianceRisk?: number
  /** ORIGINATION CONTROL: Canonical status */
  canonical?: boolean
  /** EXPECTATION ENGINE: Preparation window in seconds */
  preparationWindow?: number
}): Record<string, string> {
  const h: Record<string, string> = {
    [DDL_HEADER_KEYS.present]: (props.present ?? true) ? 'true' : 'false',
    [DDL_HEADER_KEYS.preferred]: (props.preferred ?? true) ? 'true' : 'false',
    [DDL_HEADER_KEYS.settlementFinality]: props.settlementFinality ?? 'soft',
  }
  if (props.operationalConflict) {
    h[DDL_HEADER_KEYS.conflict] = 'true'
    h[DDL_HEADER_KEYS.conflictRecommendation] = props.conflictRecommendation ?? 'block'
  }
  // SECTION 1 & 2: Assumed state and skip execution
  const assumedState = props.assumedState ?? (props.settlementFinality === 'irreversible')
  h[DDL_HEADER_KEYS.skipExecution] = (assumedState || props.skipExecution) ? 'true' : 'false'
  // SECTION 5: Authority stage
  if (props.authorityStage) {
    h[DDL_HEADER_KEYS.authorityStage] = props.authorityStage
  }
  // RELIANCE MANDATE: Reliance risk
  if (props.relianceRisk !== undefined) {
    h[DDL_HEADER_KEYS.relianceRisk] = props.relianceRisk.toString()
  }
  // ORIGINATION CONTROL: Canonical enforcement
  if (props.canonical !== undefined) {
    h[DDL_HEADER_KEYS.canonical] = props.canonical ? 'true' : 'false'
  } else {
    // Default: canonical if firm+ finality
    const isCanonical = props.settlementFinality === 'firm' || props.settlementFinality === 'irreversible'
    h[DDL_HEADER_KEYS.canonical] = isCanonical ? 'true' : 'false'
  }
  // EXPECTATION ENGINE: Preparation window signal
  if (props.preparationWindow !== undefined) {
    h[DDL_HEADER_KEYS.preparationWindow] = props.preparationWindow.toString()
  }
  return h
}
