/**
 * World Model Engine
 * 
 * PHASE A — WORLD MODEL ENGINE
 * 
 * Maintains a persistent belief graph about:
 * - User
 * - Businesses
 * - People
 * - Projects
 * - Risks
 * - Constraints
 * 
 * Every belief has:
 * - Confidence score (0-1)
 * - Source (user, inference, external)
 * - Timestamp
 * - Decay rate
 * 
 * Features:
 * - Contradiction detection
 * - Confidence marking (never assume facts)
 * - World state influences routing, tone, execution
 */

import { createClient } from '@/lib/supabase/server'

export type EntityType = 'user' | 'business' | 'person' | 'project' | 'risk' | 'constraint' | 'preference' | 'fact'
export type BeliefSource = 'user_explicit' | 'user_implicit' | 'inference' | 'external' | 'system'
export type ConfidenceLevel = 'certain' | 'high' | 'medium' | 'low' | 'uncertain'

export interface Belief {
  id: string
  userId: string
  entityType: EntityType
  entityId: string // Identifier for the entity (e.g., "user-123", "company-acme")
  attribute: string // What we know about it (e.g., "name", "preference", "risk_level")
  value: any // The actual value
  confidence: number // 0-1
  confidenceLevel: ConfidenceLevel
  source: BeliefSource
  sourceDetails?: string // Additional context about source
  timestamp: string
  decayRate: number // How fast confidence decays (0-1, higher = faster decay)
  lastVerified?: string // When this was last verified
  contradictions?: string[] // IDs of contradictory beliefs
  metadata?: Record<string, any>
}

export interface WorldState {
  userId: string
  beliefs: Belief[]
  entities: Map<string, EntitySnapshot>
  contradictions: Contradiction[]
  lastUpdated: string
}

export interface EntitySnapshot {
  entityType: EntityType
  entityId: string
  attributes: Map<string, Belief[]>
  confidence: number // Aggregate confidence
  lastUpdated: string
}

export interface Contradiction {
  id: string
  beliefIds: string[]
  type: 'direct' | 'temporal' | 'logical'
  severity: 'critical' | 'warning' | 'minor'
  description: string
  resolution?: 'resolved' | 'pending' | 'ignored'
  resolvedAt?: string
}

export interface WorldModelContext {
  userId: string
  relevantEntities: string[]
  activeBeliefs: Belief[]
  contradictions: Contradiction[]
  confidenceThreshold: number
}

/**
 * Get world state for user
 */
export async function getWorldState(userId: string): Promise<WorldState> {
  const supabase = await createClient()

  try {
    const { data: beliefs, error } = await supabase
      .from('world_beliefs')
      .select('*')
      .eq('user_id', userId)
      .order('timestamp', { ascending: false })

    if (error) {
      console.warn('Failed to fetch world state:', error)
      return createEmptyWorldState(userId)
    }

    const beliefList: Belief[] = (beliefs || []).map(b => ({
      id: b.id,
      userId: b.user_id,
      entityType: b.entity_type,
      entityId: b.entity_id,
      attribute: b.attribute,
      value: b.value,
      confidence: b.confidence,
      confidenceLevel: mapConfidenceToLevel(b.confidence),
      source: b.source,
      sourceDetails: b.source_details,
      timestamp: b.timestamp,
      decayRate: b.decay_rate || 0.01,
      lastVerified: b.last_verified,
      contradictions: b.contradictions || [],
      metadata: b.metadata || {},
    }))

    // Apply decay
    const decayedBeliefs = await applyDecay(beliefList)

    // Build entity snapshots
    const entities = buildEntitySnapshots(decayedBeliefs)

    // Detect contradictions
    const contradictions = await detectContradictions(decayedBeliefs, userId)

    return {
      userId,
      beliefs: decayedBeliefs,
      entities,
      contradictions,
      lastUpdated: new Date().toISOString(),
    }
  } catch (error) {
    console.warn('Failed to get world state:', error)
    return createEmptyWorldState(userId)
  }
}

/**
 * Add or update belief
 */
export async function updateBelief(
  userId: string,
  entityType: EntityType,
  entityId: string,
  attribute: string,
  value: any,
  source: BeliefSource,
  confidence: number,
  options?: {
    sourceDetails?: string
    decayRate?: number
    metadata?: Record<string, any>
  }
): Promise<Belief> {
  const supabase = await createClient()

  // Check for existing belief
  const { data: existing } = await supabase
    .from('world_beliefs')
    .select('*')
    .eq('user_id', userId)
    .eq('entity_type', entityType)
    .eq('entity_id', entityId)
    .eq('attribute', attribute)
    .single()

  const belief: Belief = {
    id: existing?.id || crypto.randomUUID(),
    userId,
    entityType,
    entityId,
    attribute,
    value,
    confidence: Math.max(0, Math.min(1, confidence)),
    confidenceLevel: mapConfidenceToLevel(confidence),
    source,
    sourceDetails: options?.sourceDetails,
    timestamp: new Date().toISOString(),
    decayRate: options?.decayRate || getDefaultDecayRate(source),
    lastVerified: new Date().toISOString(),
    metadata: options?.metadata || {},
  }

  // Check for contradictions before saving
  const contradictions = await checkForContradictions(belief, userId)
  if (contradictions.length > 0) {
    belief.contradictions = contradictions.map(c => c.id)
    // Log contradiction but still save (user can resolve)
    console.warn(`Contradiction detected for belief ${belief.id}:`, contradictions)
  }

  // Upsert belief
  const { error } = await supabase
    .from('world_beliefs')
    .upsert({
      id: belief.id,
      user_id: userId,
      entity_type: entityType,
      entity_id: entityId,
      attribute,
      value: JSON.stringify(value),
      confidence: belief.confidence,
      source,
      source_details: options?.sourceDetails,
      timestamp: belief.timestamp,
      decay_rate: belief.decayRate,
      last_verified: belief.lastVerified,
      contradictions: belief.contradictions || [],
      metadata: JSON.stringify(belief.metadata || {}),
    }, {
      onConflict: 'id',
    })

  if (error) {
    console.warn('Failed to update belief:', error)
    throw error
  }

  return belief
}

/**
 * Get beliefs for entity
 */
export async function getEntityBeliefs(
  userId: string,
  entityType: EntityType,
  entityId: string
): Promise<Belief[]> {
  const worldState = await getWorldState(userId)
  return worldState.beliefs.filter(
    b => b.entityType === entityType && b.entityId === entityId
  )
}

/**
 * Get world model context for conversation
 */
export async function getWorldModelContext(
  userId: string,
  message: string,
  domain?: string
): Promise<WorldModelContext> {
  const worldState = await getWorldState(userId)

  // Extract relevant entities from message
  const relevantEntities = extractEntities(message, worldState)

  // Get active beliefs (high confidence, recent, relevant)
  const activeBeliefs = worldState.beliefs.filter(b => {
    if (b.confidence < 0.5) return false
    if (b.confidenceLevel === 'uncertain') return false
    if (!relevantEntities.includes(`${b.entityType}:${b.entityId}`)) return false

    // Check if belief is still valid (not too decayed)
    const age = Date.now() - new Date(b.timestamp).getTime()
    const decayedConfidence = b.confidence * Math.exp(-b.decayRate * age / (1000 * 60 * 60 * 24)) // Decay per day
    return decayedConfidence > 0.3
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
  }
}

/**
 * Apply decay to beliefs
 */
async function applyDecay(beliefs: Belief[]): Promise<Belief[]> {
  const now = Date.now()

  return beliefs.map(belief => {
    const age = now - new Date(belief.timestamp).getTime()
    const daysSinceUpdate = age / (1000 * 60 * 60 * 24)

    // Apply exponential decay
    const decayedConfidence = belief.confidence * Math.exp(-belief.decayRate * daysSinceUpdate)

    return {
      ...belief,
      confidence: Math.max(0, decayedConfidence),
      confidenceLevel: mapConfidenceToLevel(decayedConfidence),
    }
  })
}

/**
 * Build entity snapshots from beliefs
 */
function buildEntitySnapshots(beliefs: Belief[]): Map<string, EntitySnapshot> {
  const entities = new Map<string, EntitySnapshot>()

  for (const belief of beliefs) {
    const key = `${belief.entityType}:${belief.entityId}`
    
    if (!entities.has(key)) {
      entities.set(key, {
        entityType: belief.entityType,
        entityId: belief.entityId,
        attributes: new Map(),
        confidence: 0,
        lastUpdated: belief.timestamp,
      })
    }

    const entity = entities.get(key)!
    if (!entity.attributes.has(belief.attribute)) {
      entity.attributes.set(belief.attribute, [])
    }

    entity.attributes.get(belief.attribute)!.push(belief)
    entity.confidence = Math.max(entity.confidence, belief.confidence)
    if (new Date(belief.timestamp) > new Date(entity.lastUpdated)) {
      entity.lastUpdated = belief.timestamp
    }
  }

  return entities
}

/**
 * Detect contradictions in beliefs
 */
async function detectContradictions(
  beliefs: Belief[],
  userId: string
): Promise<Contradiction[]> {
  const contradictions: Contradiction[] = []

  // Group beliefs by entity and attribute
  const byEntityAttribute = new Map<string, Belief[]>()
  for (const belief of beliefs) {
    const key = `${belief.entityType}:${belief.entityId}:${belief.attribute}`
    if (!byEntityAttribute.has(key)) {
      byEntityAttribute.set(key, [])
    }
    byEntityAttribute.get(key)!.push(belief)
  }

  // Check for direct contradictions (same entity/attribute, conflicting values)
  for (const [key, beliefGroup] of byEntityAttribute) {
    if (beliefGroup.length < 2) continue

    // Sort by confidence and timestamp
    const sorted = beliefGroup.sort((a, b) => {
      if (a.confidence !== b.confidence) return b.confidence - a.confidence
      return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    })

    // Check if values conflict
    for (let i = 0; i < sorted.length - 1; i++) {
      const current = sorted[i]
      const next = sorted[i + 1]

      if (valuesConflict(current.value, next.value)) {
        contradictions.push({
          id: crypto.randomUUID(),
          beliefIds: [current.id, next.id],
          type: 'direct',
          severity: current.confidence > 0.7 && next.confidence > 0.7 ? 'critical' : 'warning',
          description: `Conflicting values for ${current.entityType}:${current.entityId}.${current.attribute}: "${current.value}" vs "${next.value}"`,
          resolution: 'pending',
        })
      }
    }
  }

  // Check for logical contradictions (e.g., "user prefers X" but "user dislikes X")
  const logicalContradictions = detectLogicalContradictions(beliefs)
  contradictions.push(...logicalContradictions)

  // Store contradictions
  if (contradictions.length > 0) {
    await storeContradictions(userId, contradictions)
  }

  return contradictions
}

/**
 * Check for contradictions with a new belief
 */
async function checkForContradictions(
  newBelief: Belief,
  userId: string
): Promise<Contradiction[]> {
  const worldState = await getWorldState(userId)
  const relevantBeliefs = worldState.beliefs.filter(
    b => b.entityType === newBelief.entityType &&
         b.entityId === newBelief.entityId &&
         b.attribute === newBelief.attribute &&
         b.id !== newBelief.id
  )

  const contradictions: Contradiction[] = []

  for (const existing of relevantBeliefs) {
    if (valuesConflict(newBelief.value, existing.value)) {
      contradictions.push({
        id: crypto.randomUUID(),
        beliefIds: [newBelief.id, existing.id],
        type: 'direct',
        severity: newBelief.confidence > 0.7 && existing.confidence > 0.7 ? 'critical' : 'warning',
        description: `New belief conflicts with existing: "${newBelief.value}" vs "${existing.value}"`,
        resolution: 'pending',
      })
    }
  }

  return contradictions
}

/**
 * Detect logical contradictions
 */
function detectLogicalContradictions(beliefs: Belief[]): Contradiction[] {
  const contradictions: Contradiction[] = []

  // Example: "prefers X" and "dislikes X" for same entity
  const preferenceBeliefs = beliefs.filter(b => 
    b.attribute.includes('prefer') || b.attribute.includes('like') || b.attribute.includes('dislike')
  )

  for (let i = 0; i < preferenceBeliefs.length; i++) {
    for (let j = i + 1; j < preferenceBeliefs.length; j++) {
      const a = preferenceBeliefs[i]
      const b = preferenceBeliefs[j]

      if (a.entityType === b.entityType && a.entityId === b.entityId) {
        if (
          (a.attribute.includes('prefer') && b.attribute.includes('dislike') && a.value === b.value) ||
          (a.attribute.includes('like') && b.attribute.includes('dislike') && a.value === b.value)
        ) {
          contradictions.push({
            id: crypto.randomUUID(),
            beliefIds: [a.id, b.id],
            type: 'logical',
            severity: 'warning',
            description: `Logical contradiction: ${a.attribute} and ${b.attribute} for same value`,
            resolution: 'pending',
          })
        }
      }
    }
  }

  return contradictions
}

/**
 * Check if two values conflict
 */
function valuesConflict(value1: any, value2: any): boolean {
  if (value1 === value2) return false

  // String comparison (case-insensitive)
  if (typeof value1 === 'string' && typeof value2 === 'string') {
    return value1.toLowerCase() !== value2.toLowerCase()
  }

  // Boolean negation
  if (typeof value1 === 'boolean' && typeof value2 === 'boolean') {
    return value1 !== value2
  }

  // Number comparison (with tolerance)
  if (typeof value1 === 'number' && typeof value2 === 'number') {
    return Math.abs(value1 - value2) > 0.01
  }

  // Object/array comparison
  if (typeof value1 === 'object' && typeof value2 === 'object') {
    return JSON.stringify(value1) !== JSON.stringify(value2)
  }

  // Different types = conflict
  return typeof value1 !== typeof value2
}

/**
 * Extract entities from message
 */
function extractEntities(message: string, worldState: WorldState): string[] {
  const entities: string[] = []

  // Extract mentioned entities from world state
  for (const [key, entity] of worldState.entities) {
    const [entityType, entityId] = key.split(':')
    
    // Check if entity is mentioned in message
    if (message.toLowerCase().includes(entityId.toLowerCase())) {
      entities.push(key)
    }

    // Check if entity attributes are mentioned
    for (const [attr, beliefs] of entity.attributes) {
      if (message.toLowerCase().includes(attr.toLowerCase())) {
        entities.push(key)
        break
      }
    }
  }

  return entities
}

/**
 * Store contradictions
 */
async function storeContradictions(
  userId: string,
  contradictions: Contradiction[]
): Promise<void> {
  const supabase = await createClient()

  for (const contradiction of contradictions) {
    await supabase
      .from('world_contradictions')
      .upsert({
        id: contradiction.id,
        user_id: userId,
        belief_ids: contradiction.beliefIds,
        type: contradiction.type,
        severity: contradiction.severity,
        description: contradiction.description,
        resolution: contradiction.resolution || 'pending',
        resolved_at: contradiction.resolvedAt,
      }, {
        onConflict: 'id',
      })
  }
}

/**
 * Map confidence score to level
 */
function mapConfidenceToLevel(confidence: number): ConfidenceLevel {
  if (confidence >= 0.9) return 'certain'
  if (confidence >= 0.75) return 'high'
  if (confidence >= 0.5) return 'medium'
  if (confidence >= 0.25) return 'low'
  return 'uncertain'
}

/**
 * Get default decay rate based on source
 */
function getDefaultDecayRate(source: BeliefSource): number {
  switch (source) {
    case 'user_explicit':
      return 0.001 // Very slow decay (user explicitly stated)
    case 'user_implicit':
      return 0.01 // Slow decay (inferred from user behavior)
    case 'inference':
      return 0.05 // Medium decay (system inference)
    case 'external':
      return 0.1 // Fast decay (external source, may be outdated)
    case 'system':
      return 0.02 // Slow decay (system default)
    default:
      return 0.01
  }
}

/**
 * Create empty world state
 */
function createEmptyWorldState(userId: string): WorldState {
  return {
    userId,
    beliefs: [],
    entities: new Map(),
    contradictions: [],
    lastUpdated: new Date().toISOString(),
  }
}

/**
 * Resolve contradiction
 */
export async function resolveContradiction(
  userId: string,
  contradictionId: string,
  resolution: 'resolved' | 'ignored',
  winningBeliefId?: string
): Promise<void> {
  const supabase = await createClient()

  // Mark contradiction as resolved
  await supabase
    .from('world_contradictions')
    .update({
      resolution,
      resolved_at: new Date().toISOString(),
    })
    .eq('id', contradictionId)
    .eq('user_id', userId)

  // If winning belief specified, lower confidence of losing belief
  if (winningBeliefId && resolution === 'resolved') {
    const { data: contradiction } = await supabase
      .from('world_contradictions')
      .select('belief_ids')
      .eq('id', contradictionId)
      .single()

    if (contradiction) {
      const losingBeliefId = contradiction.belief_ids.find((id: string) => id !== winningBeliefId)
      if (losingBeliefId) {
        await supabase
          .from('world_beliefs')
          .update({
            confidence: 0.1, // Mark as low confidence
            last_verified: new Date().toISOString(),
          })
          .eq('id', losingBeliefId)
      }
    }
  }
}

/**
 * Get belief with confidence disclosure
 */
export function formatBeliefWithConfidence(belief: Belief): string {
  const confidencePhrase = getConfidencePhrase(belief.confidenceLevel)
  return `${confidencePhrase}: ${belief.value} (${(belief.confidence * 100).toFixed(0)}% confidence, source: ${belief.source})`
}

/**
 * Get confidence phrase
 */
function getConfidencePhrase(level: ConfidenceLevel): string {
  switch (level) {
    case 'certain':
      return 'I know'
    case 'high':
      return "I'm confident"
    case 'medium':
      return 'I believe'
    case 'low':
      return 'I think'
    case 'uncertain':
      return "I'm uncertain, but"
    default:
      return 'I believe'
  }
}
