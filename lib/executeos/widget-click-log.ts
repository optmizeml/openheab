/**
 * Widget click log (Step 0 + Step 2): last 200 widget actions for repro/debug.
 * Client-only; stores in localStorage so /dev/bug-bash can read it.
 */

const STORAGE_KEY = 'executeos_widget_click_log'
const MAX_ENTRIES = 200

export interface WidgetClickEntry {
  widgetId: string
  label: string
  clientActionId: string
  threadId: string | null
  goalId: string | null
  runId: string | null
  payload: Record<string, unknown>
  timestamp: string
  resolvedContext?: { threadId?: string; goalId?: string; runId?: string }
}

function getLog(): WidgetClickEntry[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    return JSON.parse(raw)
  } catch {
    return []
  }
}

function setLog(entries: WidgetClickEntry[]) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(-MAX_ENTRIES)))
  } catch {}
}

export function logWidgetClick(entry: Omit<WidgetClickEntry, 'timestamp'>): void {
  const full: WidgetClickEntry = { ...entry, timestamp: new Date().toISOString() }
  const log = getLog()
  log.push(full)
  setLog(log)
}

export function getWidgetClickLog(limit = 200): WidgetClickEntry[] {
  const log = getLog()
  return log.slice(-limit)
}

export function clearWidgetClickLog(): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {}
}
