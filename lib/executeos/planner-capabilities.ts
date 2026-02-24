/**
 * Open-world planner capability list.
 * Single source of truth: built from capability registry so new capabilities
 * appear automatically. CRE resolves unknown steps (native → browser → assisted → delegated → cognitive).
 */

import { capabilityRegistry } from './capability-registry'

const CACHE_TTL_MS = 60_000
let cachedList: string | null = null
let cacheUntil = 0

/** Reset cache (for tests). */
export function __resetPlannerCapabilityCache(): void {
  cachedList = null
  cacheUntil = 0
}

/** Domain from capability id (prefix before first dot). */
function domainOf(id: string): string {
  const i = id.indexOf('.')
  return i > 0 ? id.slice(0, i) : id
}

/**
 * Build capability list from registry. Never throws: on failure returns a minimal
 * placeholder and still instructs open-world planning.
 * Cached 60s per process.
 */
export async function getPlannerCapabilityList(): Promise<string> {
  const now = Date.now()
  if (cachedList != null && now < cacheUntil) {
    return cachedList
  }
  try {
    const all = capabilityRegistry.getAll()
    if (all.length === 0) {
      cachedList = `- content.generate (generate content)
- data.parse (parse data)
- email.send, email.draft (email)
- calendar.create_event, calendar.find_availability (calendar)
- drive.upload_file, drive.create_folder (drive)
- web.navigate, web.click, web.submit_form (web)
- file.upload, file.parse_pdf_text (files)`
      cacheUntil = now + CACHE_TTL_MS
      return cachedList
    }
    const sorted = [...all].sort((a, b) => {
      const d = domainOf(a.id).localeCompare(domainOf(b.id))
      return d !== 0 ? d : a.id.localeCompare(b.id)
    })
    const lines = sorted.map((c) => {
      const perms = c.requires?.map((r) => r.provider).filter(Boolean) || []
      const permStr = perms.length ? `; requires: ${perms.join(', ')}` : ''
      const side = c.sideEffect ? '; side-effect' : ''
      return `- ${c.id}: ${(c.description || '').replace(/\s+/g, ' ').trim().slice(0, 80)} (risk: ${c.riskLevel}${permStr}${side})`
    })
    cachedList = lines.join('\n')
    cacheUntil = now + CACHE_TTL_MS
    return cachedList
  } catch {
    cachedList = `- content.generate, data.parse
- email.send, email.draft, calendar.create_event, drive.upload_file
- web.navigate, web.click, web.submit_form, file.upload
(Capabilities temporarily unavailable; open-world planning still applies.)`
    cacheUntil = now + CACHE_TTL_MS
    return cachedList
  }
}

/** Open-world instruction for planner. */
export const PLANNER_OPEN_WORLD_INSTRUCTION = `OPEN WORLD: The user may ask for ANY task (book flights, order food, post on social, fill forms, research, send messages, etc.). Use the listed capabilities when they fit; otherwise create a step with a clear description. Never say you can't or that something is impossible—always produce a plan. Break complex goals into subgoals with dependencies; use unblockCondition for paused steps. Assume CRE will resolve unknown steps via native, browser, assisted, delegated, or cognitive.`
