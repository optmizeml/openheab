/**
 * OPERATOR CORE PERFECTION — Verification Independence
 * Confirmed requires ≥2 verification sources from ≥2 INDEPENDENCE CLASSES.
 */

export type IndependenceClass =
  | 'ui_state'
  | 'out_of_band_message'
  | 'artifact'
  | 'counterparty_ack'
  | 'time_delayed_recheck'
  | 'payment_ledger'

export const INDEPENDENCE_CLASS: Record<string, IndependenceClass> = {
  ui_state: 'ui_state',
  out_of_band_message: 'out_of_band_message',
  artifact: 'artifact',
  counterparty_ack: 'counterparty_ack',
  time_delayed_recheck: 'time_delayed_recheck',
  payment_ledger: 'payment_ledger',
}

/** Map source type to independence class. document_proof = artifact (download) not screenshot. */
export function getIndependenceClassForSourceType(
  sourceType: string,
  value?: Record<string, unknown>
): IndependenceClass {
  switch (sourceType) {
    case 'interface_state':
    case 'confirmation_message':
      return 'ui_state'
    case 'email_received':
      return 'out_of_band_message'
    case 'document_proof':
      return 'artifact'
    case 'counterparty_ack':
      return 'counterparty_ack'
    case 'future_state_check':
      return 'time_delayed_recheck'
    default:
      return 'ui_state'
  }
}

/**
 * Check if passing sources span ≥2 distinct independence classes.
 */
export function hasRequiredIndependenceClasses(
  passingSources: Array<{ sourceType: string; value?: Record<string, unknown> }>,
  requiredDistinctClasses: number = 2
): boolean {
  const classes = new Set<IndependenceClass>()
  for (const s of passingSources) {
    classes.add(getIndependenceClassForSourceType(s.sourceType, s.value))
  }
  return classes.size >= requiredDistinctClasses
}

/**
 * If only ui_state exists, return the second class to add (time_delayed_recheck).
 */
export function getFallbackSecondClass(
  passingSources: Array<{ sourceType: string }>
): IndependenceClass | null {
  const classes = new Set<IndependenceClass>()
  for (const s of passingSources) {
    classes.add(getIndependenceClassForSourceType(s.sourceType))
  }
  if (classes.size >= 2) return null
  if (classes.has('ui_state') && classes.size === 1) return 'time_delayed_recheck'
  return null
}
