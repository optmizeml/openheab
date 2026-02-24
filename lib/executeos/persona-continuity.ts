/**
 * Persona Continuity Layer
 * 
 * PHASE A: Cognitive Parity (ChatGPT++)
 * 
 * Soft memory of tone, style, preferences
 * Never affects execution decisions
 * Makes the system feel like one consistent mind
 */

import { createClient } from '@/lib/supabase/server'

export interface PersonaPreferences {
  userId: string
  tone: 'professional' | 'casual' | 'friendly' | 'formal' | 'conversational'
  verbosity: 'concise' | 'normal' | 'detailed'
  style: 'direct' | 'narrative' | 'analytical' | 'creative'
  preferences: {
    useEmojis?: boolean
    useExamples?: boolean
    useAnalogies?: boolean
    preferLists?: boolean
    preferStories?: boolean
  }
  domainPreferences: Record<string, {
    tone?: string
    verbosity?: string
    style?: string
  }>
  updatedAt: string
}

/**
 * Get persona preferences for user
 */
export async function getPersonaPreferences(
  userId: string
): Promise<PersonaPreferences | null> {
  const supabase = await createClient()
  
  const { data, error } = await supabase
    .from('persona_preferences')
    .select('*')
    .eq('user_id', userId)
    .single()
  
  if (error || !data) {
    return null
  }
  
  return {
    userId: data.user_id,
    tone: data.tone || 'professional',
    verbosity: data.verbosity || 'normal',
    style: data.style || 'direct',
    preferences: data.preferences || {},
    domainPreferences: data.domain_preferences || {},
    updatedAt: data.updated_at,
  }
}

/**
 * Update persona preferences
 */
export async function updatePersonaPreferences(
  userId: string,
  updates: Partial<PersonaPreferences>
): Promise<void> {
  const supabase = await createClient()
  
  const { error } = await supabase
    .from('persona_preferences')
    .upsert({
      user_id: userId,
      tone: updates.tone,
      verbosity: updates.verbosity,
      style: updates.style,
      preferences: updates.preferences,
      domain_preferences: updates.domainPreferences,
      updated_at: new Date().toISOString(),
    }, {
      onConflict: 'user_id',
    })
  
  if (error) {
    console.error('Failed to update persona preferences:', error)
    throw error
  }
}

/**
 * Infer preferences from conversation
 */
export async function inferPersonaPreferences(
  userId: string,
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }>
): Promise<Partial<PersonaPreferences>> {
  // Analyze conversation to infer preferences
  const userMessages = conversationHistory
    .filter(m => m.role === 'user')
    .map(m => m.content)
    .join(' ')
  
  const assistantMessages = conversationHistory
    .filter(m => m.role === 'assistant')
    .map(m => m.content)
    .join(' ')
  
  const preferences: Partial<PersonaPreferences> = {}
  
  // Infer tone
  if (userMessages.includes('!') || userMessages.match(/[A-Z]{3,}/)) {
    preferences.tone = 'casual'
  } else if (userMessages.includes('please') || userMessages.includes('thank')) {
    preferences.tone = 'formal'
  }
  
  // Infer verbosity
  const avgUserLength = userMessages.length / Math.max(1, conversationHistory.filter(m => m.role === 'user').length)
  if (avgUserLength < 50) {
    preferences.verbosity = 'concise'
  } else if (avgUserLength > 200) {
    preferences.verbosity = 'detailed'
  }
  
  // Infer style preferences
  if (assistantMessages.includes('•') || assistantMessages.includes('- ')) {
    preferences.preferences = { preferLists: true }
  }
  
  return preferences
}

/**
 * Apply persona to prompt
 */
export function applyPersonaToPrompt(
  basePrompt: string,
  persona: PersonaPreferences | null
): string {
  if (!persona) {
    return basePrompt
  }
  
  let enhancedPrompt = basePrompt
  
  // Add tone guidance
  if (persona.tone) {
    enhancedPrompt += `\n\nTone: ${persona.tone}`
  }
  
  // Add verbosity guidance
  if (persona.verbosity === 'concise') {
    enhancedPrompt += `\n\nBe concise. Get to the point quickly.`
  } else if (persona.verbosity === 'detailed') {
    enhancedPrompt += `\n\nBe thorough. Provide detailed explanations.`
  }
  
  // Add style guidance
  if (persona.style === 'analytical') {
    enhancedPrompt += `\n\nUse analytical structure. Break down concepts systematically.`
  } else if (persona.style === 'narrative') {
    enhancedPrompt += `\n\nUse narrative structure. Tell a story when appropriate.`
  }
  
  // Add preference guidance
  if (persona.preferences.useExamples) {
    enhancedPrompt += `\n\nInclude examples when helpful.`
  }
  if (persona.preferences.useAnalogies) {
    enhancedPrompt += `\n\nUse analogies to explain complex concepts.`
  }
  if (persona.preferences.preferLists) {
    enhancedPrompt += `\n\nUse bullet points or numbered lists when organizing information.`
  }
  
  return enhancedPrompt
}
