/**
 * PHASE E: Memory Correction & Forgiveness
 * 
 * Users must be able to:
 * - Say "Forget that"
 * - Say "That's wrong"
 * - Correct stored beliefs
 * - Review what the system remembers
 * 
 * Add:
 * - Memory versioning
 * - Confidence decay over time
 * - Never overwrite memory silently
 */

import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'

export interface MemoryCorrection {
  id: string
  userId: string
  originalBeliefId: string
  correctionType: 'forget' | 'correct' | 'update'
  correction: string
  newValue?: any
  timestamp: string
}

export interface MemoryReview {
  beliefs: Array<{
    id: string
    entityType: string
    attribute: string
    value: any
    confidence: number
    source: string
    timestamp: string
    version: number
  }>
  totalCount: number
}

/**
 * Detect correction intent from message
 */
export async function detectCorrectionIntent(
  message: string
): Promise<{
  isCorrection: boolean
  type?: 'forget' | 'correct' | 'update'
  target?: string
}> {
  const openai = getOpenAIClient()

  const prompt = `Detect if this message is a memory correction:

Message: "${message}"

Look for:
- "Forget that" / "Forget about" / "Don't remember"
- "That's wrong" / "That's incorrect" / "That's not right"
- "Actually" / "Correction" / "Update"
- "I don't like X" / "I prefer Y" (correction)

Return JSON:
{
  "isCorrection": true/false,
  "type": "forget" | "correct" | "update" | null,
  "target": "what to forget/correct (if clear)"
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a correction intent detector. Be conservative - only flag clear corrections.',
        },
        { role: 'user', content: prompt },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const content = response.choices[0]?.message?.content || '{}'
    let result: any = {}
    try {
      result = JSON.parse(content)
    } catch (parseError) {
      // LLM returned text instead of JSON - not a correction
      console.warn('Correction intent detection: LLM returned non-JSON, assuming no correction')
      return { isCorrection: false }
    }
    return {
      isCorrection: result.isCorrection || false,
      type: result.type || undefined,
      target: result.target || undefined,
    }
  } catch (error) {
    console.warn('Correction intent detection failed:', error)
    // Fallback: check for common patterns
    const lowerMessage = message.toLowerCase()
    if (lowerMessage.includes('forget') || lowerMessage.includes("don't remember")) {
      return { isCorrection: true, type: 'forget' }
    }
    if (lowerMessage.includes('wrong') || lowerMessage.includes('incorrect') || lowerMessage.includes("that's not")) {
      return { isCorrection: true, type: 'correct' }
    }
    if (lowerMessage.includes('actually') || lowerMessage.includes('correction') || lowerMessage.includes('update')) {
      return { isCorrection: true, type: 'update' }
    }
    return { isCorrection: false }
  }
}

/**
 * Forget a belief
 */
export async function forgetBelief(
  userId: string,
  beliefId: string,
  reason?: string
): Promise<void> {
  const supabase = await createClient()

  try {
    // Mark belief as forgotten (don't delete, version it)
    await supabase
      .from('world_model_beliefs')
      .update({
        forgotten: true,
        forgotten_at: new Date().toISOString(),
        forgotten_reason: reason,
      })
      .eq('id', beliefId)
      .eq('user_id', userId)

    // Log correction
    await supabase.from('memory_corrections').insert({
      user_id: userId,
      original_belief_id: beliefId,
      correction_type: 'forget',
      correction: reason || 'User requested to forget',
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    console.warn('Failed to forget belief:', error)
  }
}

/**
 * Correct a belief
 */
export async function correctBelief(
  userId: string,
  beliefId: string,
  newValue: any,
  reason?: string
): Promise<void> {
  const supabase = await createClient()

  try {
    // Get original belief
    const { data: original } = await supabase
      .from('world_model_beliefs')
      .select('*')
      .eq('id', beliefId)
      .eq('user_id', userId)
      .single()

    if (!original) {
      throw new Error('Belief not found')
    }

    // Create new version (don't overwrite)
    const newVersion = (original.version || 1) + 1

    await supabase.from('world_model_beliefs').insert({
      user_id: userId,
      entity_type: original.entity_type,
      entity_id: original.entity_id,
      attribute: original.attribute,
      value: newValue,
      confidence: 0.9, // High confidence for user corrections
      source: 'user_correction',
      timestamp: new Date().toISOString(),
      version: newVersion,
      previous_version_id: beliefId,
    })

    // Mark original as superseded
    await supabase
      .from('world_model_beliefs')
      .update({
        superseded: true,
        superseded_at: new Date().toISOString(),
        superseded_by_version: newVersion,
      })
      .eq('id', beliefId)

    // Log correction
    await supabase.from('memory_corrections').insert({
      user_id: userId,
      original_belief_id: beliefId,
      correction_type: 'correct',
      correction: reason || 'User correction',
      new_value: newValue,
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    console.warn('Failed to correct belief:', error)
  }
}

/**
 * Update a belief
 */
export async function updateBelief(
  userId: string,
  beliefId: string,
  updates: Partial<{
    value: any
    confidence: number
  }>,
  reason?: string
): Promise<void> {
  const supabase = await createClient()

  try {
    // Get original belief
    const { data: original } = await supabase
      .from('world_model_beliefs')
      .select('*')
      .eq('id', beliefId)
      .eq('user_id', userId)
      .single()

    if (!original) {
      throw new Error('Belief not found')
    }

    // Create new version with updates
    const newVersion = (original.version || 1) + 1

    await supabase.from('world_model_beliefs').insert({
      user_id: userId,
      entity_type: original.entity_type,
      entity_id: original.entity_id,
      attribute: original.attribute,
      value: updates.value !== undefined ? updates.value : original.value,
      confidence: updates.confidence !== undefined ? updates.confidence : original.confidence,
      source: 'user_update',
      timestamp: new Date().toISOString(),
      version: newVersion,
      previous_version_id: beliefId,
    })

    // Mark original as superseded
    await supabase
      .from('world_model_beliefs')
      .update({
        superseded: true,
        superseded_at: new Date().toISOString(),
        superseded_by_version: newVersion,
      })
      .eq('id', beliefId)

    // Log correction
    await supabase.from('memory_corrections').insert({
      user_id: userId,
      original_belief_id: beliefId,
      correction_type: 'update',
      correction: reason || 'User update',
      new_value: updates.value,
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    console.warn('Failed to update belief:', error)
  }
}

/**
 * Review what the system remembers
 */
export async function reviewMemory(
  userId: string,
  options?: {
    entityType?: string
    limit?: number
    includeForgotten?: boolean
  }
): Promise<MemoryReview> {
  const supabase = await createClient()

  try {
    let query = supabase
      .from('world_model_beliefs')
      .select('id, entity_type, attribute, value, confidence, source, timestamp, version')
      .eq('user_id', userId)
      .order('timestamp', { ascending: false })

    if (!options?.includeForgotten) {
      query = query.eq('forgotten', false)
    }

    if (options?.entityType) {
      query = query.eq('entity_type', options.entityType)
    }

    if (options?.limit) {
      query = query.limit(options.limit)
    }

    const { data: beliefs } = await query

    return {
      beliefs: (beliefs || []).map(b => ({
        id: b.id,
        entityType: b.entity_type,
        attribute: b.attribute,
        value: b.value,
        confidence: b.confidence,
        source: b.source,
        timestamp: b.timestamp,
        version: b.version || 1,
      })),
      totalCount: beliefs?.length || 0,
    }
  } catch (error) {
    console.warn('Failed to review memory:', error)
    return { beliefs: [], totalCount: 0 }
  }
}

/**
 * Apply confidence decay over time
 */
export async function applyConfidenceDecay(userId: string): Promise<void> {
  const supabase = await createClient()

  try {
    // Get beliefs older than 30 days
    const thirtyDaysAgo = new Date()
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)

    const { data: oldBeliefs } = await supabase
      .from('world_model_beliefs')
      .select('id, confidence, timestamp')
      .eq('user_id', userId)
      .eq('forgotten', false)
      .lt('timestamp', thirtyDaysAgo.toISOString())

    if (!oldBeliefs || oldBeliefs.length === 0) {
      return
    }

    // Decay confidence by 10% per 30 days (capped at 0.3)
    for (const belief of oldBeliefs) {
      const daysOld = Math.floor(
        (Date.now() - new Date(belief.timestamp).getTime()) / (1000 * 60 * 60 * 24)
      )
      const decayFactor = Math.max(0.3, 1 - (daysOld / 30) * 0.1)
      const newConfidence = Math.max(0.3, belief.confidence * decayFactor)

      if (newConfidence < belief.confidence) {
        await supabase
          .from('world_model_beliefs')
          .update({ confidence: newConfidence })
          .eq('id', belief.id)
      }
    }
  } catch (error) {
    console.warn('Failed to apply confidence decay:', error)
  }
}
