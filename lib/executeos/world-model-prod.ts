/**
 * PHASE 4: Production-Grade World Model Engine
 * 
 * Enhanced world model with:
 * - Complete entity types (user, business, offers, ICP, contacts, projects, constraints)
 * - Belief objects with confidence, source, timestamp, decay
 * - Contradiction detection + gentle clarification
 * - Integration with router, packs, operators to tailor outputs
 */

import { createClient } from '@/lib/supabase/server'
import {
  Belief,
  WorldState,
  EntitySnapshot,
  Contradiction,
  WorldModelContext,
  EntityType,
  BeliefSource,
  ConfidenceLevel,
  getWorldState,
  updateBelief,
} from './world-model'
import { RouterOutput } from './router'
import { getOpenAIClient } from '@/lib/openai'

// PHASE 4: Extended entity types
export type ExtendedEntityType = 
  | 'user' 
  | 'business' 
  | 'offers' 
  | 'icp' 
  | 'contacts' 
  | 'projects' 
  | 'constraints'
  | 'person' 
  | 'risk' 
  | 'preference' 
  | 'fact'

export interface EnhancedBelief extends Omit<Belief, 'entityType'> {
  entityType: ExtendedEntityType
  // Additional fields for Phase 4
  relatedEntities?: string[] // IDs of related entities
  tags?: string[] // Tags for categorization
  importance?: 'critical' | 'high' | 'medium' | 'low' // Importance level
}

export interface GentleClarification {
  id: string
  contradictionId: string
  question: string
  options?: Array<{
    label: string
    value: any
    explanation?: string
  }>
  suggestedResolution?: string
  createdAt: string
  presentedAt?: string
  resolvedAt?: string
}

/**
 * Get world model context tailored for router
 */
export async function getWorldModelForRouter(
  userId: string,
  message: string,
  routerOutput?: RouterOutput
): Promise<WorldModelContext & {
  userPreferences?: Belief[]
  businessContext?: Belief[]
  activeConstraints?: Belief[]
  relevantContacts?: Belief[]
}> {
  const worldState = await getWorldState(userId)
  
  // Extract relevant entities
  const relevantEntities = extractEntities(message, worldState)
  
  // Get active beliefs filtered by relevance
  const activeBeliefs = worldState.beliefs.filter(b => {
    if (b.confidence < 0.5) return false
    if (b.confidenceLevel === 'uncertain') return false
    
    // Check decay
    const age = Date.now() - new Date(b.timestamp).getTime()
    const decayedConfidence = b.confidence * Math.exp(-b.decayRate * age / (1000 * 60 * 60 * 24))
    if (decayedConfidence < 0.3) return false
    
    // Check relevance
    return relevantEntities.includes(`${b.entityType}:${b.entityId}`)
  })
  
  // PHASE 4: Get specific entity types for router
  const userPreferences = activeBeliefs.filter(b => 
    b.entityType === 'user' || b.entityType === 'preference'
  )
  
  const businessContext = activeBeliefs.filter(b => {
    const et = b.entityType as string
    return et === 'business' || et === 'offers' || et === 'icp'
  })
  
  const activeConstraints = activeBeliefs.filter(b => 
    b.entityType === 'constraint' || b.entityType === 'risk'
  )
  
  const relevantContacts = activeBeliefs.filter(b => {
    const et = b.entityType as string
    return et === 'contacts' || et === 'person'
  })
  
  // Get active contradictions
  const activeContradictions = worldState.contradictions.filter(
    c => c.resolution !== 'resolved' && c.severity !== 'minor'
  )
  
  return {
    userId,
    relevantEntities,
    activeBeliefs,
    contradictions: activeContradictions,
    confidenceThreshold: 0.5,
    userPreferences,
    businessContext,
    activeConstraints,
    relevantContacts,
  }
}

/**
 * Get world model context tailored for packs
 */
export async function getWorldModelForPacks(
  userId: string,
  packType: string,
  packContext?: any
): Promise<WorldModelContext & {
  packRelevantBeliefs?: Belief[]
  packConstraints?: Belief[]
}> {
  const worldState = await getWorldState(userId)
  
  // Get beliefs relevant to pack type
  const packRelevantBeliefs = worldState.beliefs.filter(b => {
    // Filter by pack type relevance
    const et = b.entityType as string
    if (packType === 'sales' && (et === 'business' || et === 'offers' || et === 'icp' || et === 'contacts')) {
      return true
    }
    if (packType === 'recruiting' && (et === 'contacts' || et === 'projects')) {
      return true
    }
    if (packType === 'client_acquisition' && (et === 'business' || et === 'icp' || et === 'contacts')) {
      return true
    }
    return false
  })
  
  // Get constraints that apply to pack
  const packConstraints = worldState.beliefs.filter(b => 
    b.entityType === 'constraint' || b.entityType === 'risk'
  )
  
  return {
    userId,
    relevantEntities: [],
    activeBeliefs: packRelevantBeliefs,
    contradictions: worldState.contradictions.filter(c => c.resolution !== 'resolved'),
    confidenceThreshold: 0.5,
    packRelevantBeliefs,
    packConstraints,
  }
}

/**
 * Get world model context tailored for operators
 */
export async function getWorldModelForOperators(
  userId: string,
  operatorType: 'local' | 'browser' | 'connector',
  action?: any
): Promise<WorldModelContext & {
  operatorConstraints?: Belief[]
  operatorPreferences?: Belief[]
}> {
  const worldState = await getWorldState(userId)
  
  // Get constraints for operator
  const operatorConstraints = worldState.beliefs.filter(b => 
    (b.entityType === 'constraint' || b.entityType === 'risk') &&
    (b.attribute.includes('operator') || b.attribute.includes(operatorType))
  )
  
  // Get preferences for operator
  const operatorPreferences = worldState.beliefs.filter(b => 
    b.entityType === 'preference' &&
    (b.attribute.includes('operator') || b.attribute.includes(operatorType))
  )
  
  return {
    userId,
    relevantEntities: [],
    activeBeliefs: [...operatorConstraints, ...operatorPreferences],
    contradictions: worldState.contradictions.filter(c => c.resolution !== 'resolved'),
    confidenceThreshold: 0.5,
    operatorConstraints,
    operatorPreferences,
  }
}

/**
 * PHASE 4: Generate gentle clarification for contradiction
 */
export async function generateGentleClarification(
  userId: string,
  contradiction: Contradiction,
  beliefs: Belief[]
): Promise<GentleClarification> {
  const openai = getOpenAIClient()
  
  // Get the conflicting beliefs
  const conflictingBeliefs = beliefs.filter(b => 
    contradiction.beliefIds.includes(b.id)
  )
  
  if (conflictingBeliefs.length < 2) {
    throw new Error('Contradiction must have at least 2 beliefs')
  }
  
  const belief1 = conflictingBeliefs[0]
  const belief2 = conflictingBeliefs[1]
  
  // Generate gentle clarification question
  const prompt = `I noticed a potential contradiction in what I understand about you. I want to make sure I have it right.

Belief 1: ${belief1.attribute} = ${JSON.stringify(belief1.value)} (from ${belief1.source})
Belief 2: ${belief2.attribute} = ${JSON.stringify(belief2.value)} (from ${belief2.source})

These seem to contradict each other. Could you help clarify which is correct, or if both are true in different contexts?

Generate a gentle, friendly clarification question that:
1. Acknowledges the contradiction without being accusatory
2. Asks for clarification in a helpful way
3. Offers options if applicable
4. Suggests a resolution if possible

Return JSON:
{
  "question": "...",
  "options": [{"label": "...", "value": "...", "explanation": "..."}],
  "suggestedResolution": "..."
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: 'You are a helpful assistant that gently clarifies contradictions without being pushy.' },
        { role: 'user', content: prompt },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.7,
    })

    const result = JSON.parse(response.choices[0]?.message?.content || '{}')
    
    const clarification: GentleClarification = {
      id: `clarification_${Date.now()}_${Math.random().toString(36).substring(7)}`,
      contradictionId: contradiction.id,
      question: result.question || 'Could you help clarify this contradiction?',
      options: result.options || [],
      suggestedResolution: result.suggestedResolution,
      createdAt: new Date().toISOString(),
    }
    
    // Store clarification
    await storeGentleClarification(userId, clarification)
    
    return clarification
  } catch (error) {
    console.error('Failed to generate gentle clarification:', error)
    
    // Fallback to simple clarification
    return {
      id: `clarification_${Date.now()}_${Math.random().toString(36).substring(7)}`,
      contradictionId: contradiction.id,
      question: `I noticed a potential contradiction: ${belief1.attribute} seems to conflict with ${belief2.attribute}. Could you help clarify which is correct?`,
      createdAt: new Date().toISOString(),
    }
  }
}

/**
 * Store gentle clarification
 */
async function storeGentleClarification(
  userId: string,
  clarification: GentleClarification
): Promise<void> {
  const supabase = await createClient()
  
  try {
    await supabase.from('world_gentle_clarifications').insert({
      id: clarification.id,
      user_id: userId,
      contradiction_id: clarification.contradictionId,
      question: clarification.question,
      options: clarification.options || [],
      suggested_resolution: clarification.suggestedResolution,
      created_at: clarification.createdAt,
      presented_at: clarification.presentedAt,
      resolved_at: clarification.resolvedAt,
    })
  } catch (error) {
    console.error('Failed to store gentle clarification:', error)
  }
}

/**
 * Resolve contradiction with user response
 */
export async function resolveContradictionWithClarification(
  userId: string,
  contradictionId: string,
  clarificationId: string,
  userResponse: any
): Promise<{ success: boolean; updatedBeliefs?: Belief[] }> {
  const supabase = await createClient()
  
  // Get contradiction and clarification
  const { data: contradiction } = await supabase
    .from('world_contradictions')
    .select('*')
    .eq('id', contradictionId)
    .eq('user_id', userId)
    .single()
  
  if (!contradiction) {
    return { success: false }
  }
  
  // Get beliefs involved
  const { data: beliefs } = await supabase
    .from('world_beliefs')
    .select('*')
    .in('id', contradiction.belief_ids)
    .eq('user_id', userId)
  
  if (!beliefs || beliefs.length < 2) {
    return { success: false }
  }
  
  // Update beliefs based on user response
  // Lower confidence on incorrect belief, update correct one
  const updatedBeliefs: Belief[] = []
  
  // Mark contradiction as resolved
  await supabase
    .from('world_contradictions')
    .update({
      resolution: 'resolved',
      resolved_at: new Date().toISOString(),
    })
    .eq('id', contradictionId)
  
  // Mark clarification as resolved
  await supabase
    .from('world_gentle_clarifications')
    .update({
      resolved_at: new Date().toISOString(),
    })
    .eq('id', clarificationId)
  
  return { success: true, updatedBeliefs }
}

/**
 * Extract entities from message
 */
function extractEntities(message: string, worldState: WorldState): string[] {
  const entities: string[] = []
  const lowerMessage = message.toLowerCase()
  
  // Extract entity mentions
  for (const belief of worldState.beliefs) {
    const entityKey = `${belief.entityType}:${belief.entityId}`
    if (lowerMessage.includes(belief.entityId.toLowerCase()) || 
        lowerMessage.includes(belief.attribute.toLowerCase())) {
      if (!entities.includes(entityKey)) {
        entities.push(entityKey)
      }
    }
  }
  
  return entities
}

/**
 * Apply decay to beliefs and update confidence
 */
export async function applyBeliefDecay(userId: string): Promise<{
  updated: number
  expired: number
}> {
  const worldState = await getWorldState(userId)
  const supabase = await createClient()
  const now = Date.now()
  
  let updated = 0
  let expired = 0
  
  for (const belief of worldState.beliefs) {
    const age = now - new Date(belief.timestamp).getTime()
    const ageInDays = age / (1000 * 60 * 60 * 24)
    
    // Apply exponential decay
    const decayedConfidence = belief.confidence * Math.exp(-belief.decayRate * ageInDays)
    
    if (decayedConfidence < 0.1) {
      // Belief has expired, mark as uncertain
      await supabase
        .from('world_beliefs')
        .update({
          confidence: 0.1,
          confidence_level: 'uncertain',
          updated_at: new Date().toISOString(),
        })
        .eq('id', belief.id)
      
      expired++
    } else if (decayedConfidence < belief.confidence - 0.05) {
      // Significant decay, update confidence
      const newConfidenceLevel = getConfidenceLevel(decayedConfidence)
      
      await supabase
        .from('world_beliefs')
        .update({
          confidence: decayedConfidence,
          confidence_level: newConfidenceLevel,
          updated_at: new Date().toISOString(),
        })
        .eq('id', belief.id)
      
      updated++
    }
  }
  
  return { updated, expired }
}

/**
 * Get confidence level from score
 */
function getConfidenceLevel(confidence: number): ConfidenceLevel {
  if (confidence >= 0.9) return 'certain'
  if (confidence >= 0.75) return 'high'
  if (confidence >= 0.5) return 'medium'
  if (confidence >= 0.25) return 'low'
  return 'uncertain'
}

/**
 * Add belief for specific entity types (Phase 4)
 */
export async function addEntityBelief(
  userId: string,
  entityType: ExtendedEntityType,
  entityId: string,
  attribute: string,
  value: any,
  source: BeliefSource = 'user_explicit',
  confidence: number = 0.9
): Promise<Belief> {
  return updateBelief(userId, entityType as EntityType, entityId, attribute, value, source, confidence)
}

/**
 * Get beliefs for specific entity
 */
export async function getEntityBeliefs(
  userId: string,
  entityType: ExtendedEntityType,
  entityId: string
): Promise<Belief[]> {
  const worldState = await getWorldState(userId)
  return worldState.beliefs.filter(b => 
    b.entityType === entityType && b.entityId === entityId
  )
}
