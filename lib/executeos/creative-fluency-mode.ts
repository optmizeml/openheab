/**
 * Creative Fluency Mode
 * 
 * PHASE A: Cognitive Parity (ChatGPT++)
 * 
 * Removes rigidity, allows:
 * - Fiction
 * - Poetry
 * - Emotional storytelling
 * - Style imitation
 * - Artistic risk
 * - Only available in THINK mode
 */

import { getOpenAIClient } from '@/lib/openai'

export type CreativeStyle = 
  | 'fiction'
  | 'poetry'
  | 'narrative'
  | 'dialogue'
  | 'stream_of_consciousness'
  | 'experimental'
  | 'imitation'

export interface CreativeRequest {
  message: string
  style: CreativeStyle
  tone?: 'serious' | 'humorous' | 'melancholic' | 'uplifting' | 'dark' | 'whimsical'
  length?: 'short' | 'medium' | 'long' | 'epic'
  imitateStyle?: string // "Write like [author/style]"
  allowRisk: boolean // Allow experimental/risky creative choices
}

export interface CreativeResponse {
  content: string
  style: CreativeStyle
  artisticChoices: string[] // What creative risks were taken
  emotionalArc?: string // For narratives
}

/**
 * Creative Fluency Mode
 * 
 * High creativity, low constraints
 * Only in THINK mode
 */
export async function creativeFluency(
  request: CreativeRequest
): Promise<CreativeResponse> {
  const openai = getOpenAIClient()
  
  const systemPrompt = `You are a creative writing engine. Your job is to generate original, creative content with artistic freedom.

CRITICAL RULES:
- NO execution language ("I will", "I'll send")
- NO planning or action verbs
- ONLY creative content generation
- Take artistic risks when allowRisk is true
- Match the requested style exactly
- Use the specified tone throughout
- ${request.imitateStyle ? `Imitate the style of: ${request.imitateStyle}` : ''}

Style: ${request.style}
Tone: ${request.tone || 'neutral'}
Length: ${request.length || 'medium'}
Allow Risk: ${request.allowRisk ? 'Yes - be bold and experimental' : 'No - stay conventional'}

Generate creative content that is engaging, original, and matches the requested style.`

  const lengthGuidance = {
    short: 'Keep it concise (100-300 words)',
    medium: 'Moderate length (300-800 words)',
    long: 'Extended length (800-2000 words)',
    epic: 'Very long form (2000+ words)',
  }[request.length || 'medium']

  const userPrompt = `${request.message}\n\n${lengthGuidance}`

  const response = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    temperature: request.allowRisk ? 0.95 : 0.85, // Higher temperature for creativity
    max_tokens: request.length === 'epic' ? 4000 : request.length === 'long' ? 2000 : 1000,
  })

  const content = response.choices[0]?.message?.content || ''
  
  // Extract artistic choices (heuristic)
  const artisticChoices: string[] = []
  if (request.allowRisk) {
    if (content.includes('experimental') || content.includes('unconventional')) {
      artisticChoices.push('Experimental structure')
    }
    if (content.match(/[^\w\s]/g)?.length || 0 > 10) {
      artisticChoices.push('Unconventional punctuation')
    }
    if (content.split('\n').length > 20) {
      artisticChoices.push('Poetic line breaks')
    }
  }

  // Extract emotional arc for narratives
  let emotionalArc: string | undefined
  if (request.style === 'narrative' || request.style === 'fiction') {
    // Try to identify emotional progression
    const hasConflict = content.includes('conflict') || content.includes('struggle')
    const hasResolution = content.includes('resolution') || content.includes('resolve')
    if (hasConflict && hasResolution) {
      emotionalArc = 'Rising action → Conflict → Resolution'
    } else if (hasConflict) {
      emotionalArc = 'Rising tension'
    }
  }

  return {
    content,
    style: request.style,
    artisticChoices,
    emotionalArc,
  }
}
