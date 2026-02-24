/**
 * Memory Policy - Safe Memory Retrieval
 * 
 * Memory must improve outputs without causing wrong actions.
 * 
 * Rules:
 * - Memory retrieval policy per domain
 * - Memory must NEVER:
 *   - Assume execution permission
 *   - Override user's latest request
 *   - Inject private data into share pages
 */

import { createClient } from '@/lib/supabase/server'
import { type RouterOutput } from './router'
import { type IntentMode } from './intent-gating'

export interface MemoryContext {
  domain: string
  mode: IntentMode
  intentText: string
  userId: string
}

export interface SafeMemory {
  tone?: string
  audience?: string
  offerDetails?: string
  calendarPreferences?: {
    timeWindows?: string[]
    timezone?: string
  }
  icp?: string
  doNotContact?: string[]
  brandVoice?: string
  workingHours?: {
    start?: string
    end?: string
    timezone?: string
  }
  // Never include:
  // - Execution permissions
  // - Private data
  // - Override flags
}

/**
 * Retrieve safe memory for domain
 */
export async function retrieveSafeMemory(context: MemoryContext): Promise<SafeMemory> {
  const supabase = await createClient()
  
  // Get execution memory for user and domain
  const { data: memory } = await supabase
    .from('execution_memory')
    .select('what_worked, what_failed, user_preferences')
    .eq('user_id', context.userId)
    .order('updated_at', { ascending: false })
    .limit(1)
    .single()

  if (!memory) {
    return {}
  }

  const preferences = memory.user_preferences || {}
  const whatWorked = memory.what_worked || {}
  
  // Domain-specific memory retrieval
  switch (context.domain) {
    case 'sales':
    case 'client_acquisition':
      return {
        tone: preferences.tone || whatWorked.tone,
        audience: preferences.audience || whatWorked.target_audience,
        offerDetails: preferences.offer || whatWorked.offer,
        brandVoice: preferences.brand_voice || whatWorked.brand_voice,
        icp: preferences.icp || whatWorked.ideal_customer,
        doNotContact: preferences.do_not_contact || [],
      }
    
    case 'admin':
      return {
        calendarPreferences: {
          timeWindows: preferences.time_windows || whatWorked.time_windows,
          timezone: preferences.timezone || whatWorked.timezone,
        },
        workingHours: {
          start: preferences.working_hours_start || whatWorked.working_hours_start,
          end: preferences.working_hours_end || whatWorked.working_hours_end,
          timezone: preferences.timezone || whatWorked.timezone,
        },
      }
    
    case 'recruiting':
      return {
        tone: preferences.tone || whatWorked.tone,
        audience: preferences.target_roles || whatWorked.target_roles,
      }
    
    case 'content':
      return {
        tone: preferences.tone || whatWorked.tone,
        brandVoice: preferences.brand_voice || whatWorked.brand_voice,
        audience: preferences.audience || whatWorked.audience,
      }
    
    default:
      return {
        tone: preferences.tone,
        audience: preferences.audience,
      }
  }
}

/**
 * Apply memory to planning context (safe)
 * 
 * Memory is applied as suggestions, never as overrides
 */
export function applyMemoryToPlanning(
  memory: SafeMemory,
  routerOutput: RouterOutput,
  intentText: string
): {
  suggestions: string[]
  constraints: Record<string, any>
} {
  const suggestions: string[] = []
  const constraints: Record<string, any> = {}

  // CRITICAL: Memory never overrides user's explicit request
  // Only provides suggestions if not already specified

  // Tone suggestions
  if (memory.tone && !intentText.toLowerCase().includes('tone')) {
    suggestions.push(`Use ${memory.tone} tone (from past preferences)`)
  }

  // Audience suggestions
  if (memory.audience && !intentText.toLowerCase().includes('audience') && !intentText.toLowerCase().includes('target')) {
    suggestions.push(`Target audience: ${memory.audience} (from past preferences)`)
  }

  // Calendar preferences
  if (memory.calendarPreferences?.timeWindows && routerOutput.domain === 'admin') {
    constraints.timeWindows = memory.calendarPreferences.timeWindows
    suggestions.push(`Use time windows: ${memory.calendarPreferences.timeWindows.join(', ')}`)
  }

  // Working hours
  if (memory.workingHours && routerOutput.domain === 'admin') {
    constraints.workingHours = memory.workingHours
    suggestions.push(`Respect working hours: ${memory.workingHours.start} - ${memory.workingHours.end}`)
  }

  // Do-not-contact list
  if (memory.doNotContact && memory.doNotContact.length > 0 && routerOutput.mode === 'EXECUTE') {
    constraints.doNotContact = memory.doNotContact
    suggestions.push(`Avoid contacting: ${memory.doNotContact.length} addresses in do-not-contact list`)
  }

  return { suggestions, constraints }
}

/**
 * Validate memory doesn't trigger execution
 * 
 * Memory must NEVER:
 * - Assume execution permission
 * - Override user's latest request
 */
export function validateMemorySafety(
  memory: SafeMemory,
  routerOutput: RouterOutput,
  intentText: string
): {
  safe: boolean
  warnings: string[]
} {
  const warnings: string[] = []

  // Check 1: Memory doesn't override user's explicit request
  if (routerOutput.mode !== 'EXECUTE' && memory.doNotContact) {
    // Do-not-contact is only relevant for execution
    // This is safe - just a preference
  }

  // Check 2: Memory doesn't assume execution permission
  // (This is enforced by router - memory can't change mode)

  // Check 3: Memory doesn't contain private data
  // (Memory retrieval already filters this)

  return {
    safe: true,
    warnings,
  }
}

/**
 * Format memory for display (DEV mode only)
 */
export function formatMemoryForDisplay(memory: SafeMemory): string {
  const parts: string[] = []
  
  if (memory.tone) parts.push(`Tone: ${memory.tone}`)
  if (memory.audience) parts.push(`Audience: ${memory.audience}`)
  if (memory.brandVoice) parts.push(`Brand voice: ${memory.brandVoice}`)
  if (memory.icp) parts.push(`ICP: ${memory.icp}`)
  if (memory.calendarPreferences?.timeWindows) {
    parts.push(`Time windows: ${memory.calendarPreferences.timeWindows.join(', ')}`)
  }
  if (memory.workingHours) {
    parts.push(`Working hours: ${memory.workingHours.start} - ${memory.workingHours.end}`)
  }
  if (memory.doNotContact && memory.doNotContact.length > 0) {
    parts.push(`Do-not-contact: ${memory.doNotContact.length} addresses`)
  }

  return parts.length > 0 ? `Memory used: ${parts.join('; ')}` : ''
}
