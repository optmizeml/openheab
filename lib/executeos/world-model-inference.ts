/**
 * World Model Inference
 * 
 * PHASE A — WORLD MODEL ENGINE
 * 
 * Infers beliefs from conversations and updates world model
 */

import { updateBelief, type WorldModelContext } from './world-model'
import type { RouterOutput } from './router'
import { getOpenAIClient } from '@/lib/openai'

/**
 * Infer and update beliefs from conversation
 */
export async function inferAndUpdateBeliefs(
  userId: string,
  message: string,
  response: string,
  routerOutput: RouterOutput,
  worldContext: WorldModelContext
): Promise<void> {
  try {
    // Extract explicit user statements
    const explicitBeliefs = extractExplicitBeliefs(message, userId)
    for (const belief of explicitBeliefs) {
      await updateBelief(
        userId,
        belief.entityType,
        belief.entityId,
        belief.attribute,
        belief.value,
        'user_explicit',
        0.9, // High confidence for explicit statements
        {
          sourceDetails: `Extracted from user message: "${message.substring(0, 100)}"`,
        }
      )
    }

    // Infer implicit beliefs using LLM
    const implicitBeliefs = await inferImplicitBeliefs(message, response, routerOutput, userId)
    for (const belief of implicitBeliefs) {
      await updateBelief(
        userId,
        belief.entityType,
        belief.entityId,
        belief.attribute,
        belief.value,
        'user_implicit',
        belief.confidence,
        {
          sourceDetails: `Inferred from conversation`,
        }
      )
    }
  } catch (error) {
    console.warn('Failed to infer beliefs:', error)
  }
}

/**
 * Extract explicit beliefs from user message
 */
function extractExplicitBeliefs(message: string, userId: string = 'user'): Array<{
  entityType: 'user' | 'business' | 'person' | 'project' | 'preference'
  entityId: string
  attribute: string
  value: any
}> {
  const beliefs: Array<{
    entityType: 'user' | 'business' | 'person' | 'project' | 'preference'
    entityId: string
    attribute: string
    value: any
  }> = []

  const lower = message.toLowerCase()

  // Extract preferences
  const preferencePatterns = [
    { pattern: /i (?:prefer|like|love) (.+?)(?:\.|$)/i, attribute: 'prefers' },
    { pattern: /i (?:don'?t|do not) (?:like|want|need) (.+?)(?:\.|$)/i, attribute: 'dislikes' },
    { pattern: /i (?:always|never) (.+?)(?:\.|$)/i, attribute: 'always_does' },
  ]

  for (const { pattern, attribute } of preferencePatterns) {
    const match = message.match(pattern)
    if (match) {
      beliefs.push({
        entityType: 'preference',
        entityId: userId,
        attribute,
        value: match[1].trim(),
      })
    }
  }

  // Extract constraints
  const constraintPatterns = [
    { pattern: /(?:can'?t|cannot|must not|should not) (.+?)(?:\.|$)/i, attribute: 'constraint' },
    { pattern: /(?:never|always) (.+?)(?:\.|$)/i, attribute: 'rule' },
  ]

  for (const { pattern, attribute } of constraintPatterns) {
    const match = message.match(pattern)
    if (match) {
      beliefs.push({
        entityType: 'preference', // Use 'preference' instead of 'constraint'/'risk' (not in EntityType enum)
        entityId: userId,
        attribute,
        value: match[1].trim(),
      })
    }
  }

  return beliefs
}

/**
 * Infer implicit beliefs using LLM
 */
async function inferImplicitBeliefs(
  message: string,
  response: string,
  routerOutput: RouterOutput,
  userId: string
): Promise<Array<{
  entityType: 'user' | 'business' | 'person' | 'project' | 'preference'
  entityId: string
  attribute: string
  value: any
  confidence: number
}>> {
  const openai = getOpenAIClient()

  try {
    const prompt = `Analyze this conversation and extract implicit beliefs about the user, their preferences, constraints, or context.

User message: "${message}"
Assistant response: "${response.substring(0, 500)}"

Extract beliefs in JSON format:
[
  {
    "entityType": "user" | "preference" | "constraint",
    "entityId": "user-identifier",
    "attribute": "what-we-know",
    "value": "the-value",
    "confidence": 0.0-1.0
  }
]

Only extract beliefs with confidence > 0.5. Be conservative. Return only valid JSON array.`

    const result = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a belief extraction system. Extract only high-confidence implicit beliefs from conversations. Return valid JSON only.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.3,
      response_format: { type: 'json_object' },
    })

    const content = result.choices[0]?.message?.content
    if (!content) return []

    let parsed: any = {}
    try {
      parsed = JSON.parse(content)
    } catch (parseError) {
      // LLM returned text instead of JSON - no beliefs to infer
      console.warn('World model inference: LLM returned non-JSON, assuming no beliefs')
      return []
    }
    
    const beliefs = Array.isArray(parsed) ? parsed : parsed.beliefs || []

    return beliefs.filter((b: any) => b.confidence > 0.5)
  } catch (error) {
    console.warn('Failed to infer implicit beliefs:', error)
    return []
  }
}
