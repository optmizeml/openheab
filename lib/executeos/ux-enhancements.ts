/**
 * UX Enhancements
 * 
 * PHASE G: UX Dominance
 * 
 * Chat-First Always
 * Invisible Safety
 * Mode Transparency (Soft)
 * Trust Signals
 */

export interface UXConfig {
  showModeLabels: boolean // Soft mode transparency
  calmLanguage: boolean // Invisible safety
  trustSignals: boolean // Always-on trust signals
  chatFirst: boolean // Chat-first interface
}

export interface ModeLabel {
  mode: 'THINK' | 'EXPLORE' | 'PREPARE' | 'EXECUTE'
  label: string // User-friendly label
  icon?: string
  color?: string
}

/**
 * Get user-friendly mode label
 */
export function getModeLabel(mode: 'THINK' | 'EXPLORE' | 'PREPARE' | 'EXECUTE'): ModeLabel {
  const labels: Record<string, ModeLabel> = {
    THINK: {
      mode: 'THINK',
      label: 'Thinking',
      icon: '🧠',
      color: 'blue',
    },
    EXPLORE: {
      mode: 'EXPLORE',
      label: 'Exploring',
      icon: '🔍',
      color: 'purple',
    },
    PREPARE: {
      mode: 'PREPARE',
      label: 'Planning',
      icon: '📋',
      color: 'green',
    },
    EXECUTE: {
      mode: 'EXECUTE',
      label: 'Acting',
      icon: '⚡',
      color: 'orange',
    },
  }
  
  return labels[mode] || { mode, label: mode }
}

/**
 * Apply calm language (invisible safety)
 * 
 * Removes technical jargon, uses friendly language
 */
export function applyCalmLanguage(message: string): string {
  // Replace technical terms with friendly equivalents
  const replacements: Record<string, string> = {
    'execution failed': 'couldn\'t complete',
    'error occurred': 'something went wrong',
    'validation error': 'needs a bit more information',
    'authentication required': 'please sign in',
    'permission denied': 'you don\'t have access',
    'timeout': 'took too long',
    'circuit breaker': 'temporarily unavailable',
    'rate limit': 'too many requests',
  }
  
  let calmMessage = message
  for (const [technical, friendly] of Object.entries(replacements)) {
    calmMessage = calmMessage.replace(new RegExp(technical, 'gi'), friendly)
  }
  
  return calmMessage
}

/**
 * Generate trust signal message
 */
export function generateTrustSignal(
  action: string,
  proof?: {
    id?: string
    link?: string
    timestamp?: string
    screenshot?: string
  }
): string {
  const signals: string[] = []
  
  signals.push(`✅ ${action}`)
  
  if (proof?.id) {
    signals.push(`ID: ${proof.id}`)
  }
  
  if (proof?.link) {
    signals.push(`Link: ${proof.link}`)
  }
  
  if (proof?.timestamp) {
    signals.push(`Completed: ${proof.timestamp}`)
  }
  
  if (proof?.screenshot) {
    signals.push(`📸 Screenshot captured`)
  }
  
  return signals.join('\n')
}

/**
 * Format response with UX enhancements
 */
export function formatResponseWithUX(
  content: string,
  mode: 'THINK' | 'EXPLORE' | 'PREPARE' | 'EXECUTE',
  config: UXConfig
): {
  content: string
  modeLabel?: ModeLabel
  trustSignals?: string[]
} {
  // Apply calm language
  let formattedContent = config.calmLanguage ? applyCalmLanguage(content) : content
  
  // Get mode label if enabled
  const modeLabel = config.showModeLabels ? getModeLabel(mode) : undefined
  
  // Extract trust signals if enabled
  const trustSignals: string[] = []
  if (config.trustSignals) {
    // Look for proof/verification mentions
    if (content.includes('proof') || content.includes('completed') || content.includes('done')) {
      trustSignals.push('✅ Action completed')
    }
  }
  
  return {
    content: formattedContent,
    modeLabel,
    trustSignals: trustSignals.length > 0 ? trustSignals : undefined,
  }
}

/**
 * Chat-first interface helpers
 */
export function isChatFirstInterface(): boolean {
  // Check if we're in chat-first mode
  // This would check UI state or config
  return true // Default to chat-first
}

export function shouldShowDashboard(): boolean {
  // Only show dashboard if explicitly requested
  return false // Chat-first means no dashboard by default
}
