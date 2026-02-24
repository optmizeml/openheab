/**
 * AOR — Action family mapping (deterministic allowlist).
 * Normalizes action_key into a small set of families for role memory.
 */

export const ACTION_FAMILY_MAP: Record<string, string> = {
  update_state: 'update_state',
  repair_drift: 'repair_state',
  repair_state: 'repair_state',
  publish_proof: 'publish_proof',
  close_ticket: 'assign_owner',
  assign_owner: 'assign_owner',
  comment: 'comment_only',
  note: 'comment_only',
  message: 'comment_only',
  attach_reference: 'comment_only',
} as const

export const ACTION_FAMILIES = ['update_state', 'repair_state', 'publish_proof', 'assign_owner', 'comment_only'] as const
export type ActionFamily = (typeof ACTION_FAMILIES)[number]

/**
 * Map action_key to action_family. Unknown keys default to update_state.
 */
export function getActionFamily(actionKey: string): ActionFamily {
  const family = ACTION_FAMILY_MAP[actionKey]
  if (family && ACTION_FAMILIES.includes(family as ActionFamily)) {
    return family as ActionFamily
  }
  return 'update_state'
}
