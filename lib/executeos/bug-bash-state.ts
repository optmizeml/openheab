/**
 * Bug Bash (Step 0): persist current context so /dev/bug-bash can show it.
 * Client-only.
 */

const STORAGE_KEY = 'executeos_bug_bash_state'

export interface BugBashStateSnapshot {
  threadId?: string | null
  goalId?: string | null
  runId?: string | null
  selectedMode?: string
  selectedConfidence?: string
  lastEventId?: string | null
  visibleGoal?: string | null
  timestamp?: string
}

export function writeBugBashState(snapshot: BugBashStateSnapshot): void {
  if (typeof window === 'undefined') return
  try {
    const payload = { ...snapshot, timestamp: new Date().toISOString() }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
  } catch {}
}
