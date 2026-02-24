/**
 * Taste & Originality Engine
 * 
 * PHASE F — TASTE & ORIGINALITY ENGINE
 * 
 * Surpass "correct" — aim for excellent.
 * Features:
 * - Contrastive ideation (generate multiple options, pick best)
 * - Opinionated outputs (not generic)
 * - Style priors (learned from user)
 * - Creative risk mode (opt-in)
 */

import { createClient } from '@/lib/supabase/server'
import { executeModelCall } from './model-executor'
import { selectModel } from './model-router'
import type { RouterOutput } from './router'

export interface StylePrior {
  id: string
  userId: string
  domain: string
  preference: string
  examples: string[]
  strength: number // 0.0 - 1.0
  createdAt: string
  updatedAt: string
}

export interface ContrastiveOption {
  content: string
  originalityScore: number // 0.0 - 1.0
  qualityScore: number // 0.0 - 1.0
  opinionatedScore: number // 0.0 - 1.0
  styleMatchScore: number // 0.0 - 1.0
  combinedScore: number
  reasoning: string
}

export interface TasteConfig {
  useContrastiveIdeation: boolean
  requireOpinionated: boolean
  applyStylePriors: boolean
  creativeRiskMode: boolean
  originalityWeight: number // 0.0 - 1.0
  qualityWeight: number // 0.0 - 1.0
  opinionatedWeight: number // 0.0 - 1.0
  styleWeight: number // 0.0 - 1.0
}

/**
 * Get user's taste configuration
 */
export async function getUserTasteConfig(userId: string): Promise<TasteConfig> {
  const supabase = await createClient()

  const { data: config, error } = await supabase
    .from('user_taste_config')
    .select('*')
    .eq('user_id', userId)
    .single()

  if (error || !config) {
    // Default config
    return {
      useContrastiveIdeation: false,
      requireOpinionated: false,
      applyStylePriors: true,
      creativeRiskMode: false,
      originalityWeight: 0.3,
      qualityWeight: 0.4,
      opinionatedWeight: 0.2,
      styleWeight: 0.1,
    }
  }

  return {
    useContrastiveIdeation: config.use_contrastive_ideation || false,
    requireOpinionated: config.require_opinionated || false,
    applyStylePriors: config.apply_style_priors !== false,
    creativeRiskMode: config.creative_risk_mode || false,
    originalityWeight: config.originality_weight || 0.3,
    qualityWeight: config.quality_weight || 0.4,
    opinionatedWeight: config.opinionated_weight || 0.2,
    styleWeight: config.style_weight || 0.1,
  }
}

/**
 * Get style priors for a user and domain
 */
export async function getStylePriors(
  userId: string,
  domain: string
): Promise<StylePrior[]> {
  const supabase = await createClient()

  const { data: priors, error } = await supabase
    .from('style_priors')
    .select('*')
    .eq('user_id', userId)
    .eq('domain', domain)
    .order('strength', { ascending: false })

  if (error) {
    console.warn('Failed to get style priors:', error)
    return []
  }

  return (priors || []).map(mapStylePriorFromDb)
}

/**
 * Generate content with contrastive ideation (multiple options, pick best)
 */
export async function generateWithContrastiveIdeation(
  message: string,
  routerOutput: RouterOutput,
  userId?: string,
  numOptions: number = 3
): Promise<ContrastiveOption[]> {
  const modelSelection = await selectModel({
    mode: routerOutput.mode,
    domain: routerOutput.domain,
    difficultyScore: 0.6,
    budgetPolicy: 'moderate',
    userPreference: 'balanced',
  })

  const prompt = `Generate ${numOptions} distinct, high-quality variations of the following request. Each should be excellent, not just correct.

User request: "${message}"
Domain: ${routerOutput.domain}

For each variation, provide:
1. The content itself
2. Why it's excellent (not just correct)
3. What makes it original or distinctive

Return as JSON array:
[
  {
    "content": "...",
    "reasoning": "Why this is excellent..."
  },
  ...
]`

  try {
    const result = await executeModelCall(modelSelection, {
      messages: [
        {
          role: 'system',
          content: 'You are an expert at generating excellent, original, high-quality content. Generate multiple distinct variations, each aiming for excellence, not just correctness.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.9, // Higher temperature for more variety
      maxTokens: 2000,
      userId,
    })

    const content = result.content.trim()
    const jsonMatch = content.match(/\[[\s\S]*\]/)
    if (jsonMatch) {
      const options = JSON.parse(jsonMatch[0])
      return options.map((opt: any, idx: number) => ({
        content: opt.content || '',
        originalityScore: scoreOriginality(opt.content || ''),
        qualityScore: scoreQuality(opt.content || ''),
        opinionatedScore: scoreOpinionated(opt.content || ''),
        styleMatchScore: 0.5, // Will be calculated with style priors
        combinedScore: 0,
        reasoning: opt.reasoning || `Variation ${idx + 1}`,
      }))
    }
  } catch (error) {
    console.warn('Contrastive ideation failed:', error)
  }

  return []
}

/**
 * Score originality of content
 */
function scoreOriginality(content: string): number {
  const genericPatterns = [
    /(?:it is important|it should be noted|in conclusion|as we can see)/i,
    /(?:generally|typically|usually|often|commonly)/i,
  ]
  
  const genericMatches = genericPatterns.reduce((count, pattern) => {
    return count + (content.match(new RegExp(pattern, 'gi'))?.length || 0)
  }, 0)
  
  const originalityScore = Math.max(0, 1 - (genericMatches * 0.1))
  
  // Check for unique phrases or creative language
  const uniquePhrases = content.match(/(?:[A-Z][a-z]+ ){2,}/g)?.length || 0
  const creativeBonus = Math.min(0.2, uniquePhrases * 0.05)
  
  return Math.min(1, originalityScore + creativeBonus)
}

/**
 * Score quality of content
 */
function scoreQuality(content: string): number {
  // Length check (too short or too long reduces quality)
  const lengthScore = content.length > 50 && content.length < 2000 ? 0.8 : 0.5
  
  // Structure check (paragraphs, lists, etc.)
  const hasStructure = /(\n\n|•|1\.|2\.|3\.)/.test(content)
  const structureScore = hasStructure ? 0.9 : 0.6
  
  // Clarity check (avoid run-on sentences)
  const sentences = content.split(/[.!?]+/).filter(s => s.trim().length > 0)
  const avgSentenceLength = sentences.reduce((sum, s) => sum + s.length, 0) / (sentences.length || 1)
  const clarityScore = avgSentenceLength > 20 && avgSentenceLength < 100 ? 0.9 : 0.6
  
  return (lengthScore + structureScore + clarityScore) / 3
}

/**
 * Score how opinionated the content is
 */
function scoreOpinionated(content: string): number {
  const opinionatedPatterns = [
    /(?:I believe|I think|in my opinion|I would argue|I strongly|I recommend)/i,
    /(?:should|must|need to|important to|critical to)/i,
    /(?:better|worse|best|worst|superior|inferior)/i,
  ]
  
  const opinionatedMatches = opinionatedPatterns.reduce((count, pattern) => {
    return count + (content.match(new RegExp(pattern, 'gi'))?.length || 0)
  }, 0)
  
  // Check for hedging (reduces opinionated score)
  const hedgingPatterns = [
    /(?:maybe|perhaps|might|could|possibly|probably)/i,
    /(?:it seems|it appears|it looks like)/i,
  ]
  
  const hedgingMatches = hedgingPatterns.reduce((count, pattern) => {
    return count + (content.match(new RegExp(pattern, 'gi'))?.length || 0)
  }, 0)
  
  const opinionatedScore = Math.min(1, opinionatedMatches * 0.15)
  const hedgingPenalty = Math.min(0.3, hedgingMatches * 0.1)
  
  return Math.max(0, opinionatedScore - hedgingPenalty)
}

/**
 * Score how well content matches style priors
 */
export async function scoreStyleMatch(
  content: string,
  stylePriors: StylePrior[]
): Promise<number> {
  if (stylePriors.length === 0) return 0.5

  let totalScore = 0
  let totalWeight = 0

  for (const prior of stylePriors) {
    // Check if content matches preference patterns
    const preferenceLower = prior.preference.toLowerCase()
    const contentLower = content.toLowerCase()
    
    // Simple keyword matching (could be enhanced with semantic similarity)
    const matchesPreference = prior.examples.some(example => {
      const exampleLower = example.toLowerCase()
      return contentLower.includes(exampleLower) || 
             preferenceLower.split(' ').some(word => contentLower.includes(word))
    })
    
    const matchScore = matchesPreference ? 0.8 : 0.3
    const weight = prior.strength
    
    totalScore += matchScore * weight
    totalWeight += weight
  }

  return totalWeight > 0 ? totalScore / totalWeight : 0.5
}

/**
 * Select best option from contrastive ideation
 */
export async function selectBestOption(
  options: ContrastiveOption[],
  stylePriors: StylePrior[],
  config: TasteConfig
): Promise<ContrastiveOption | null> {
  if (options.length === 0) return null

  // Score each option with style match
  const scoredOptions = await Promise.all(
    options.map(async (option) => {
      const styleMatchScore = await scoreStyleMatch(option.content, stylePriors)
      
      const combinedScore =
        option.originalityScore * config.originalityWeight +
        option.qualityScore * config.qualityWeight +
        option.opinionatedScore * config.opinionatedWeight +
        styleMatchScore * config.styleWeight
      
      return {
        ...option,
        styleMatchScore,
        combinedScore,
      }
    })
  )

  // Sort by combined score
  scoredOptions.sort((a, b) => b.combinedScore - a.combinedScore)

  return scoredOptions[0]
}

/**
 * Enhance content with taste and originality
 */
export async function enhanceWithTaste(
  content: string,
  message: string,
  routerOutput: RouterOutput,
  userId?: string
): Promise<string> {
  if (!userId) return content

  const config = await getUserTasteConfig(userId)
  const stylePriors = userId ? await getStylePriors(userId, routerOutput.domain) : []

  // If contrastive ideation enabled, generate multiple options
  if (config.useContrastiveIdeation) {
    const options = await generateWithContrastiveIdeation(message, routerOutput, userId, 3)
    if (options.length > 0) {
      const bestOption = await selectBestOption(options, stylePriors, config)
      if (bestOption) {
        return bestOption.content
      }
    }
  }

  // Apply style priors if enabled
  if (config.applyStylePriors && stylePriors.length > 0) {
    content = applyStylePriors(content, stylePriors)
  }

  // Make more opinionated if required
  if (config.requireOpinionated) {
    content = makeOpinionated(content)
  }

  // Apply creative risk if enabled
  if (config.creativeRiskMode) {
    content = applyCreativeRisk(content)
  }

  return content
}

/**
 * Apply style priors to content
 */
function applyStylePriors(content: string, stylePriors: StylePrior[]): string {
  // Sort by strength
  const sortedPriors = [...stylePriors].sort((a, b) => b.strength - a.strength)
  
  // Apply strongest priors first
  for (const prior of sortedPriors) {
    if (prior.strength > 0.5) {
      // Could enhance content based on preference
      // For now, just ensure content aligns with preference
      const preferenceLower = prior.preference.toLowerCase()
      if (!content.toLowerCase().includes(preferenceLower)) {
        // Could add preference-aligned language
      }
    }
  }
  
  return content
}

/**
 * Make content more opinionated
 */
function makeOpinionated(content: string): string {
  // Replace hedging with stronger language
  content = content.replace(/\b(maybe|perhaps|might|could|possibly)\b/gi, 'should')
  content = content.replace(/\b(it seems|it appears|it looks like)\b/gi, 'it is')
  
  // Add opinionated phrases if not present
  if (!content.match(/(?:I believe|I think|in my opinion|I recommend)/i)) {
    // Could prepend with opinionated phrase, but be careful not to change meaning
  }
  
  return content
}

/**
 * Apply creative risk to content
 */
function applyCreativeRisk(content: string): string {
  // Add more creative language, metaphors, analogies
  // Could use LLM to enhance creativity
  // For now, just ensure content isn't too generic
  
  const genericPhrases = [
    /it is important to note/gi,
    /as we can see/gi,
    /in conclusion/gi,
  ]
  
  for (const pattern of genericPhrases) {
    content = content.replace(pattern, '')
  }
  
  return content.trim()
}

/**
 * Create or update style prior
 */
export async function createStylePrior(
  userId: string,
  domain: string,
  preference: string,
  examples: string[],
  strength: number = 0.7
): Promise<StylePrior> {
  const supabase = await createClient()

  // Check for existing prior
  const { data: existing } = await supabase
    .from('style_priors')
    .select('*')
    .eq('user_id', userId)
    .eq('domain', domain)
    .eq('preference', preference)
    .single()

  if (existing) {
    // Update existing
    const { data: updated } = await supabase
      .from('style_priors')
      .update({
        examples: [...new Set([...existing.examples, ...examples])],
        strength: Math.max(existing.strength, strength),
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
      .select()
      .single()

    return mapStylePriorFromDb(updated!)
  }

  // Create new
  const { data: newPrior, error } = await supabase
    .from('style_priors')
    .insert({
      user_id: userId,
      domain,
      preference,
      examples,
      strength,
    })
    .select()
    .single()

  if (error) {
    throw new Error(`Failed to create style prior: ${error.message}`)
  }

  return mapStylePriorFromDb(newPrior!)
}

/**
 * Map database row to StylePrior
 */
function mapStylePriorFromDb(row: any): StylePrior {
  return {
    id: row.id,
    userId: row.user_id,
    domain: row.domain,
    preference: row.preference,
    examples: row.examples || [],
    strength: row.strength || 0.7,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}
