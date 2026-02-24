/**
 * VIEW MAPPER — MPNL
 * 
 * Read-side only mapper that applies mutual passive view to OperationalState.
 * NEVER modifies underlying truth.
 */

import type { OperationalState } from '@/lib/standard/state-primitive'
import type { MutualPassiveTrustContext } from './trust-context'
import type { SettlementFinality } from '@/lib/ddl/behavior-headers'

/**
 * OperationalStateView — Extended view with trust-adjusted fields.
 * Base truth remains unchanged.
 */
export interface OperationalStateView extends OperationalState {
  view_finality: SettlementFinality // May differ from base.finality
  view_assumed: boolean // May differ from base.assumed
  view_canonical: boolean // Always same as base.canonical
  view_note?: string // Internal only, never shown externally
  suppress_reverification_hints?: boolean // Internal flag
  suppress_reconciliation_hints?: boolean // Internal flag
}

/**
 * Apply mutual passive view to OperationalState.
 * Only modifies view fields, never base truth.
 */
export function applyMutualPassiveView(
  base: OperationalState,
  trustCtx: MutualPassiveTrustContext
): OperationalStateView {
  // If trust is not active, return base state with view fields matching base
  if (!trustCtx.isActive) {
    return {
      ...base,
      view_finality: base.finality,
      view_assumed: base.assumed,
      view_canonical: base.canonical,
      suppress_reverification_hints: false,
      suppress_reconciliation_hints: false,
    }
  }

  // Trust is active: apply view transformations
  let viewFinality: SettlementFinality = base.finality
  let viewAssumed: boolean = base.assumed

  // Finality promotion (read-side only)
  if (base.finality === 'soft') {
    viewFinality = 'firm'
  } else if (base.finality === 'firm') {
    viewFinality = 'irreversible'
  }
  // irreversible stays irreversible

  // Assumed state promotion (only when view finality is irreversible)
  if (viewFinality === 'irreversible') {
    viewAssumed = true
  }
  // Otherwise keep base.assumed

  return {
    ...base, // Base truth unchanged
    view_finality: viewFinality,
    view_assumed: viewAssumed,
    view_canonical: base.canonical, // Never altered
    view_note: 'Mutual passive trust window active', // Internal only
    suppress_reverification_hints: true,
    suppress_reconciliation_hints: true,
  }
}
