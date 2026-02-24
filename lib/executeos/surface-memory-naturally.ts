/**
 * Surface Memory Naturally
 * 
 * PHASE C3: Make memory visible and editable
 * 
 * Surfaces remembered preferences naturally in responses
 * and allows inline editing/deletion
 */

import { SafeMemory } from './memory-policy'

export interface MemorySurface {
  text: string // Natural language description
  key: string // Memory key (e.g., 'tone', 'audience')
  value: any // Memory value
  editable: boolean // Can be edited inline
  deletable: boolean // Can be deleted
}

/**
 * Format memory for natural display in responses
 */
export function formatMemoryForResponse(memory: SafeMemory, domain: string): MemorySurface[] {
  const surfaces: MemorySurface[] = []

  // Tone
  if (memory.tone) {
    surfaces.push({
      text: `Using your preferred ${memory.tone} tone`,
      key: 'tone',
      value: memory.tone,
      editable: true,
      deletable: true,
    })
  }

  // Audience
  if (memory.audience) {
    surfaces.push({
      text: `Targeting ${memory.audience} as before`,
      key: 'audience',
      value: memory.audience,
      editable: true,
      deletable: true,
    })
  }

  // Brand voice
  if (memory.brandVoice) {
    surfaces.push({
      text: `Using your ${memory.brandVoice} brand voice`,
      key: 'brandVoice',
      value: memory.brandVoice,
      editable: true,
      deletable: true,
    })
  }

  // ICP
  if (memory.icp) {
    surfaces.push({
      text: `Focusing on ${memory.icp} as your ideal customer`,
      key: 'icp',
      value: memory.icp,
      editable: true,
      deletable: true,
    })
  }

  // Calendar preferences
  if (memory.calendarPreferences?.timeWindows && domain === 'admin') {
    surfaces.push({
      text: `Using your preferred time windows: ${memory.calendarPreferences.timeWindows.join(', ')}`,
      key: 'calendarPreferences',
      value: memory.calendarPreferences,
      editable: true,
      deletable: true,
    })
  }

  // Working hours
  if (memory.workingHours && domain === 'admin') {
    surfaces.push({
      text: `Respecting your working hours: ${memory.workingHours.start} - ${memory.workingHours.end}`,
      key: 'workingHours',
      value: memory.workingHours,
      editable: true,
      deletable: true,
    })
  }

  // Do-not-contact list
  if (memory.doNotContact && memory.doNotContact.length > 0) {
    surfaces.push({
      text: `Avoiding ${memory.doNotContact.length} addresses in your do-not-contact list`,
      key: 'doNotContact',
      value: memory.doNotContact,
      editable: true,
      deletable: true,
    })
  }

  return surfaces
}

/**
 * Generate natural memory mention for response
 */
export function generateMemoryMention(memory: SafeMemory, domain: string): string {
  const surfaces = formatMemoryForResponse(memory, domain)
  
  if (surfaces.length === 0) {
    return ''
  }

  // For single memory, use natural phrasing
  if (surfaces.length === 1) {
    return surfaces[0].text + '.'
  }

  // For multiple memories, combine naturally
  if (surfaces.length === 2) {
    return `${surfaces[0].text} and ${surfaces[1].text.toLowerCase()}.`
  }

  // For 3+, use list format
  const first = surfaces[0].text
  const rest = surfaces.slice(1).map(s => s.text.toLowerCase()).join(', ')
  return `${first}, ${rest}.`
}

/**
 * Extract memory from natural language correction
 */
export function parseMemoryCorrection(text: string): {
  key: string
  value: any
  action: 'update' | 'delete'
} | null {
  const lowerText = text.toLowerCase()

  // Check for delete/forget
  if (lowerText.match(/\b(forget|delete|remove|don't remember|stop using)\b/)) {
    // Try to extract what to forget
    if (lowerText.includes('tone')) {
      return { key: 'tone', value: null, action: 'delete' }
    }
    if (lowerText.includes('audience') || lowerText.includes('target')) {
      return { key: 'audience', value: null, action: 'delete' }
    }
    if (lowerText.includes('brand voice') || lowerText.includes('voice')) {
      return { key: 'brandVoice', value: null, action: 'delete' }
    }
    if (lowerText.includes('icp') || lowerText.includes('ideal customer')) {
      return { key: 'icp', value: null, action: 'delete' }
    }
  }

  // Check for update
  if (lowerText.match(/\b(use|prefer|change|update|set)\b/)) {
    // Extract tone
    const toneMatch = lowerText.match(/\b(professional|casual|friendly|formal|direct|conversational)\b/)
    if (toneMatch) {
      return { key: 'tone', value: toneMatch[1], action: 'update' }
    }

    // Extract audience
    const audienceMatch = text.match(/(?:target|audience|for)\s+([^,\.]+)/i)
    if (audienceMatch) {
      return { key: 'audience', value: audienceMatch[1].trim(), action: 'update' }
    }
  }

  return null
}
