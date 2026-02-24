/**
 * PHASE D: Confidence Dial (Output Control)
 * 
 * Conservative / Standard / Aggressive modes affecting:
 * - Tone
 * - Persuasion strength
 * - Claims
 * - Recommendations
 * 
 * Default inferred from user behavior, but always overridable.
 * Applies to sales scripts, advice, strategy, messaging.
 */

import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'

export type ConfidenceLevel = 'conservative' | 'standard' | 'aggressive'

export interface ConfidenceDialSettings {
  level: ConfidenceLevel
  inferred: boolean // Whether level was inferred from behavior
  lastUpdated: string
}

export interface ConfidenceAdjustments {
  tone: string
  persuasionStrength: number // 0.0 - 1.0
  claimCertainty: number // 0.0 - 1.0
  recommendationStrength: number // 0.0 - 1.0
}

/**
 * Get user's confidence dial setting
 */
export async function getConfidenceDial(
  userId: string
): Promise<ConfidenceDialSettings> {
  const supabase = await createClient()

  try {
    const { data } = await supabase
      .from('user_confidence_dial')
      .select('*')
      .eq('user_id', userId)
      .single()

    if (data) {
      return {
        level: data.level as ConfidenceLevel,
        inferred: data.inferred || false,
        lastUpdated: data.updated_at,
      }
    }

    // Default: infer from behavior or use standard
    const inferredLevel = await inferConfidenceLevel(userId)
    return {
      level: inferredLevel,
      inferred: true,
      lastUpdated: new Date().toISOString(),
    }
  } catch (error) {
    console.warn('Failed to get confidence dial:', error)
    return {
      level: 'standard',
      inferred: true,
      lastUpdated: new Date().toISOString(),
    }
  }
}

/**
 * Set user's confidence dial
 */
export async function setConfidenceDial(
  userId: string,
  level: ConfidenceLevel
): Promise<void> {
  const supabase = await createClient()

  try {
    await supabase
      .from('user_confidence_dial')
      .upsert({
        user_id: userId,
        level,
        inferred: false,
        updated_at: new Date().toISOString(),
      }, {
        onConflict: 'user_id',
      })
  } catch (error) {
    console.warn('Failed to set confidence dial:', error)
  }
}

/**
 * Infer confidence level from user behavior
 */
async function inferConfidenceLevel(userId: string): Promise<ConfidenceLevel> {
  const supabase = await createClient()

  try {
    // Analyze user's past content preferences
    // Check for patterns in feedback, edits, etc.
    // For now, default to standard
    return 'standard'
  } catch (error) {
    return 'standard'
  }
}

/**
 * Get confidence adjustments for a level
 */
export function getConfidenceAdjustments(level: ConfidenceLevel): ConfidenceAdjustments {
  switch (level) {
    case 'conservative':
      return {
        tone: 'cautious, measured, careful',
        persuasionStrength: 0.3,
        claimCertainty: 0.6,
        recommendationStrength: 0.4,
      }
    case 'standard':
      return {
        tone: 'balanced, confident, clear',
        persuasionStrength: 0.6,
        claimCertainty: 0.8,
        recommendationStrength: 0.7,
      }
    case 'aggressive':
      return {
        tone: 'bold, assertive, persuasive',
        persuasionStrength: 0.9,
        claimCertainty: 0.95,
        recommendationStrength: 0.9,
      }
  }
}

/**
 * Apply confidence dial to content
 */
export async function applyConfidenceDial(
  content: string,
  level: ConfidenceLevel,
  contentType: 'sales_script' | 'advice' | 'strategy' | 'messaging' | 'general'
): Promise<string> {
  const openai = getOpenAIClient()
  const adjustments = getConfidenceAdjustments(level)

  const prompt = `Rewrite this content with ${level} confidence level:

Content: "${content}"
Content Type: ${contentType}

Confidence Adjustments:
- Tone: ${adjustments.tone}
- Persuasion Strength: ${adjustments.persuasionStrength}
- Claim Certainty: ${adjustments.claimCertainty}
- Recommendation Strength: ${adjustments.recommendationStrength}

Guidelines:
${level === 'conservative' ? `
- Use cautious language ("may", "might", "consider")
- Avoid absolute claims
- Present options rather than directives
- Use softer persuasion
` : level === 'aggressive' ? `
- Use confident language ("will", "should", "must")
- Make strong claims with conviction
- Use direct recommendations
- Use strong persuasion
` : `
- Use balanced language
- Make reasonable claims
- Provide clear recommendations
- Use moderate persuasion
`}

Return the rewritten content with the appropriate confidence level applied.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: `You are a content modifier that adjusts confidence levels. Apply ${level} confidence to the content.`,
        },
        { role: 'user', content: prompt },
      ],
      temperature: 0.7,
    })

    return response.choices[0]?.message?.content || content
  } catch (error) {
    console.warn('Confidence dial application failed:', error)
    return content // Return original if modification fails
  }
}

/**
 * Detect content type for confidence dial application
 */
export function detectContentType(
  routerOutput: { mode: string; domain: string }
): 'sales_script' | 'advice' | 'strategy' | 'messaging' | 'general' {
  if (routerOutput.domain === 'sales' || routerOutput.domain === 'outreach') {
    return 'sales_script'
  }
  if (routerOutput.domain === 'strategy' || routerOutput.domain === 'planning') {
    return 'strategy'
  }
  if (routerOutput.mode === 'THINK' && routerOutput.domain === 'advice') {
    return 'advice'
  }
  if (routerOutput.domain === 'communication' || routerOutput.domain === 'email') {
    return 'messaging'
  }
  return 'general'
}
