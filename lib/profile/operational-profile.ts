/**
 * Operational Profile
 * Durable profile used by engine + UI. Real personalization.
 */

export interface OperationalProfile {
  user_id?: string
  timezone: string
  working_hours: { days: number[]; start: string; end: string }
  communication_style: 'direct' | 'warm' | 'concise' | 'detailed'
  risk_tolerance: 'low' | 'medium' | 'high'
  approval_policy: {
    payments: boolean
    browser: string
    connectors: string
  }
  default_proof_level: 'standard' | 'strict'
  priorities_ranked: string[]
  top_context: {
    role?: string
    primary_goals?: string[]
    common_tools?: string[]
  }
  pos_brief?: string
  created_at?: string
  updated_at?: string
}

export const DEFAULT_PROFILE: OperationalProfile = {
  timezone: 'UTC',
  working_hours: { days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00' },
  communication_style: 'direct',
  risk_tolerance: 'medium',
  approval_policy: { payments: true, browser: 'mode', connectors: 'jit' },
  default_proof_level: 'standard',
  priorities_ranked: ['Money', 'Time', 'Health', 'Relationships', 'Compliance'],
  top_context: {},
}

/**
 * Generate POS Brief (Personal Operating System Brief) — deterministic template.
 */
export function generatePosBrief(profile: OperationalProfile): string {
  const wh = profile.working_hours || DEFAULT_PROFILE.working_hours
  const days = (wh.days || []).length > 0 ? wh.days : [1, 2, 3, 4, 5]
  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const daysStr = days.map((d) => dayNames[(d - 1) % 7]).join(', ') || 'Mon–Fri'
  const hoursStr = `${wh.start || '09:00'}–${wh.end || '17:00'}`
  const top2 = (profile.priorities_ranked || DEFAULT_PROFILE.priorities_ranked).slice(0, 2)
  const top2Str = top2.length > 0 ? top2.join(', ') : 'Money, Time'

  const bullets: string[] = []
  bullets.push(`Your hours: ${daysStr} ${hoursStr} (${profile.timezone || 'UTC'})`)
  bullets.push(`Your priorities: ${top2Str}`)
  bullets.push(`Style: ${profile.communication_style}, Risk: ${profile.risk_tolerance}`)
  bullets.push(`Proof: ${profile.default_proof_level}`)
  bullets.push(`Pause when: AUTH / CONFIRM / UNSOLVABLE`)

  return `## How I'll handle work for you

- ${bullets.join('\n- ')}

If anything feels off, change it anytime in Settings.`
}
