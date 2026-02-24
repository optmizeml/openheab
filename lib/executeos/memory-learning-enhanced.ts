/**
 * Enhanced Memory & Learning System
 * 
 * LAW: Memory must be:
 * - Safe (never causes wrong actions)
 * - Visible in natural language
 * - Never surprising
 * 
 * Tracks:
 * - Preference memory (tone, style, format)
 * - Style memory (writing style, communication style)
 * - Risk tolerance (low, medium, high)
 * - Autonomy tolerance (how much user wants system to do)
 * - Correction learning (learns from user corrections)
 */

import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'

export interface PreferenceMemory {
  domain: string
  preferences: {
    tone?: string
    style?: string
    format?: string
    length?: 'short' | 'medium' | 'long'
    detail?: 'minimal' | 'moderate' | 'comprehensive'
  }
  strength: number // 0-1, how confident we are
  examples: string[] // Examples of user's preferred style
  lastUpdated: string
}

export interface StyleMemory {
  userId: string
  writingStyle: {
    formality: 'casual' | 'professional' | 'formal'
    verbosity: 'concise' | 'balanced' | 'detailed'
    structure: 'linear' | 'narrative' | 'analytical'
    examples: string[]
  }
  communicationStyle: {
    directness: 'indirect' | 'balanced' | 'direct'
    empathy: 'low' | 'medium' | 'high'
    examples: string[]
  }
  lastUpdated: string
}

export interface RiskToleranceMemory {
  userId: string
  tolerance: 'low' | 'medium' | 'high'
  confidence: number // 0-1
  evidence: Array<{
    action: string
    risk: 'low' | 'medium' | 'high'
    userResponse: 'approved' | 'rejected' | 'modified'
    timestamp: string
  }>
  lastUpdated: string
}

export interface CorrectionMemory {
  userId: string
  corrections: Array<{
    original: string
    corrected: string
    domain: string
    timestamp: string
    pattern?: string // Extracted pattern from correction
  }>
  learnedRules: Array<{
    pattern: string
    rule: string
    confidence: number
    examples: string[]
  }>
  lastUpdated: string
}

/**
 * Learn from user correction
 */
export async function learnFromCorrection(
  userId: string,
  original: string,
  corrected: string,
  domain: string
): Promise<void> {
  const supabase = await createClient()
  const openai = getOpenAIClient()

  // Extract pattern from correction
  const patternPrompt = `Analyze this correction and extract a reusable rule.

Original: "${original}"
Corrected: "${corrected}"
Domain: ${domain}

Extract:
1. What pattern was wrong?
2. What should it be instead?
3. When does this apply?

Return JSON:
{
  "pattern": "What was wrong (e.g., 'too formal', 'missing detail')",
  "rule": "What should happen instead (e.g., 'use casual tone', 'include examples')",
  "applicability": "When this applies (e.g., 'all sales content', 'only emails')"
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a correction pattern analyzer. Extract reusable rules from corrections.',
        },
        {
          role: 'user',
          content: patternPrompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const pattern = JSON.parse(response.choices[0]?.message?.content || '{}')

    // Store correction
    const { data: existing } = await supabase
      .from('execution_memory')
      .select('corrections, learned_rules')
      .eq('user_id', userId)
      .eq('domain', domain)
      .single()

    const corrections = (existing?.corrections as any[]) || []
    corrections.push({
      original,
      corrected,
      domain,
      timestamp: new Date().toISOString(),
      pattern: pattern.pattern,
    })

    // Update learned rules
    const learnedRules = (existing?.learned_rules as any[]) || []
    const existingRule = learnedRules.find((r: any) => r.pattern === pattern.pattern)
    
    if (existingRule) {
      // Update confidence and add example
      existingRule.confidence = Math.min(1.0, existingRule.confidence + 0.1)
      existingRule.examples.push(corrected)
    } else {
      // Create new rule
      learnedRules.push({
        pattern: pattern.pattern,
        rule: pattern.rule,
        confidence: 0.5, // Start with medium confidence
        examples: [corrected],
        applicability: pattern.applicability,
      })
    }

    // Store in execution_memory
    await supabase
      .from('execution_memory')
      .upsert({
        user_id: userId,
        domain,
        corrections,
        learned_rules: learnedRules,
        updated_at: new Date().toISOString(),
      }, {
        onConflict: 'user_id,domain',
      })
  } catch (error) {
    console.warn('Failed to learn from correction:', error)
  }
}

/**
 * Get preference memory for domain
 */
export async function getPreferenceMemory(
  userId: string,
  domain: string
): Promise<PreferenceMemory | null> {
  const supabase = await createClient()

  const { data: memory } = await supabase
    .from('execution_memory')
    .select('user_preferences, what_worked, updated_at')
    .eq('user_id', userId)
    .eq('domain', domain)
    .single()

  if (!memory) return null

  const preferences = (memory.user_preferences as any) || {}
  const whatWorked = (memory.what_worked as any) || {}

  return {
    domain,
    preferences: {
      tone: preferences.tone || whatWorked.tone,
      style: preferences.style || whatWorked.style,
      format: preferences.format || whatWorked.format,
      length: preferences.length || whatWorked.length,
      detail: preferences.detail || whatWorked.detail,
    },
    strength: preferences.strength || 0.5,
    examples: preferences.examples || [],
    lastUpdated: (memory.updated_at as string) || new Date().toISOString(),
  }
}

/**
 * Get style memory
 */
export async function getStyleMemory(userId: string): Promise<StyleMemory | null> {
  const supabase = await createClient()

  const { data: profile } = await supabase
    .from('identity_profiles')
    .select('tone, communication_style, updated_at')
    .eq('user_id', userId)
    .single()

  if (!profile) return null

  return {
    userId,
    writingStyle: {
      formality: (profile.tone as string) === 'formal' ? 'formal' : (profile.tone as string) === 'casual' ? 'casual' : 'professional',
      verbosity: 'balanced', // Could be enhanced
      structure: 'linear', // Could be enhanced
      examples: [],
    },
    communicationStyle: {
      directness: 'balanced', // Could be enhanced
      empathy: 'medium', // Could be enhanced
      examples: [],
    },
    lastUpdated: (profile.updated_at as string) || new Date().toISOString(),
  }
}

/**
 * Get risk tolerance memory
 */
export async function getRiskToleranceMemory(userId: string): Promise<RiskToleranceMemory | null> {
  const supabase = await createClient()

  const { data: model } = await supabase
    .from('user_capability_model')
    .select('risk_tolerance, risk_tolerance_confidence, updated_at')
    .eq('user_id', userId)
    .single()

  if (!model) {
    return {
      userId,
      tolerance: 'medium',
      confidence: 0.3,
      evidence: [],
      lastUpdated: new Date().toISOString(),
    }
  }

  // Get evidence from action approvals
  const { data: approvals } = await supabase
    .from('action_approvals')
    .select('action_type, risk_level, approved')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(20)

  const evidence = (approvals || []).map((a: any) => ({
    action: a.action_type,
    risk: (a.risk_level as 'low' | 'medium' | 'high') || 'medium',
    userResponse: a.approved ? 'approved' : 'rejected' as 'approved' | 'rejected',
    timestamp: new Date().toISOString(),
  }))

  return {
    userId,
    tolerance: (model.risk_tolerance as 'low' | 'medium' | 'high') || 'medium',
    confidence: (model.risk_tolerance_confidence as number) || 0.5,
    evidence,
    lastUpdated: (model.updated_at as string) || new Date().toISOString(),
  }
}

/**
 * Apply learned rules to response
 */
export async function applyLearnedRules(
  userId: string,
  domain: string,
  content: string
): Promise<string> {
  const supabase = await createClient()

  const { data: memory } = await supabase
    .from('execution_memory')
    .select('learned_rules')
    .eq('user_id', userId)
    .eq('domain', domain)
    .single()

  if (!memory?.learned_rules || memory.learned_rules.length === 0) {
    return content
  }

  // Apply high-confidence rules (>0.7)
  const highConfidenceRules = memory.learned_rules.filter((r: any) => r.confidence > 0.7)

  if (highConfidenceRules.length === 0) {
    return content
  }

  // Use LLM to apply rules
  const openai = getOpenAIClient()
  const rulesText = highConfidenceRules.map((r: any) => `- ${r.rule} (${r.pattern})`).join('\n')

  const prompt = `Apply these learned rules to the content:

Rules:
${rulesText}

Content:
${content}

Apply the rules naturally. Return the improved content.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a content editor. Apply learned rules to improve content.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.3,
    })

    return response.choices[0]?.message?.content || content
  } catch (error) {
    console.warn('Failed to apply learned rules:', error)
    return content
  }
}
