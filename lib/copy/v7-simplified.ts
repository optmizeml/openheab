/**
 * V7 — Copy Simplification
 * Replace technical terms with simple language
 */

const COPY_MAP: Record<string, string> = {
  'Execution plane': 'System',
  'execution plane': 'system',
  'Execution Plane': 'System',
  'Action family': 'Type of task',
  'action family': 'type of task',
  'Action Family': 'Type of Task',
  'Authority granted': 'Handled automatically',
  'authority granted': 'handled automatically',
  'Authority Granted': 'Handled Automatically',
  'Operational state': 'Status',
  'operational state': 'status',
  'Operational State': 'Status',
}

/**
 * Simplify copy (replace technical terms)
 */
export function simplifyCopy(text: string): string {
  let simplified = text
  for (const [technical, simple] of Object.entries(COPY_MAP)) {
    simplified = simplified.replace(new RegExp(technical, 'g'), simple)
  }
  return simplified
}

/**
 * Get simplified term
 */
export function getSimplifiedTerm(term: string): string {
  return COPY_MAP[term] || term
}
