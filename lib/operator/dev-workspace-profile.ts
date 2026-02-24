/**
 * V5.1 — dev_workspace subject profile. Cursor / dev execution constraints.
 */

export const DEV_WORKSPACE_SUBJECT_TYPE = 'dev_workspace' as const

export const DEV_WORKSPACE_SYSTEMS = ['cursor', 'github', 'local_runtime'] as const

export const DEV_WORKSPACE_ACTION_FAMILIES = ['update_state', 'repair_state', 'comment_only'] as const

export const DEV_KEYWORDS = [
  'build',
  'finish',
  'fix failing tests',
  'failing tests',
  'refactor',
  'complete feature',
  'push a pr',
  'create pr',
  'open a pr',
] as const

/**
 * Code changes (repair_state) require confirm_once or authority grant in Work life area.
 */
export function isDestructiveDevAction(actionFamily: string): boolean {
  return actionFamily === 'repair_state'
}

export function matchesDevKeywords(text: string): boolean {
  const lower = text.toLowerCase()
  return DEV_KEYWORDS.some((k) => lower.includes(k))
}
