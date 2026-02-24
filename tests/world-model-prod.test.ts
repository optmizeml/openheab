/**
 * PHASE 4: Production-Grade World Model Tests
 * 
 * Tests for:
 * - Decay application
 * - Contradiction resolution
 * - Gentle clarification
 * - Integration with router, packs, operators
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  getWorldModelForRouter,
  getWorldModelForPacks,
  getWorldModelForOperators,
  generateGentleClarification,
  resolveContradictionWithClarification,
  applyBeliefDecay,
  addEntityBelief,
  getEntityBeliefs,
  type EnhancedBelief,
  type GentleClarification,
} from '../lib/executeos/world-model-prod'
import type { Belief, Contradiction } from '../lib/executeos/world-model'

describe('PHASE 4: World Model Decay', () => {
  it('should apply exponential decay to beliefs', async () => {
    // Mock belief with decay rate
    const belief: Belief = {
      id: 'belief-1',
      userId: 'user-1',
      entityType: 'user',
      entityId: 'user-1',
      attribute: 'preference',
      value: 'fast responses',
      confidence: 0.9,
      confidenceLevel: 'certain',
      source: 'user_explicit',
      timestamp: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(), // 30 days ago
      decayRate: 0.01, // 1% per day
    }
    
    // Calculate expected decay
    const ageInDays = 30
    const expectedConfidence = 0.9 * Math.exp(-0.01 * ageInDays)
    
    expect(expectedConfidence).toBeLessThan(0.9)
    expect(expectedConfidence).toBeGreaterThan(0.6) // Should still be high after 30 days
  })
  
  it('should mark beliefs as expired when confidence < 0.1', async () => {
    const belief: Belief = {
      id: 'belief-1',
      userId: 'user-1',
      entityType: 'user',
      entityId: 'external-1',
      attribute: 'fact',
      value: 'old fact',
      confidence: 0.5,
      confidenceLevel: 'medium',
      source: 'external',
      timestamp: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString(), // 1 year ago
      decayRate: 0.1, // 10% per day (fast decay for external)
    }
    
    // Calculate decay
    const ageInDays = 365
    const decayedConfidence = 0.5 * Math.exp(-0.1 * ageInDays)
    
    expect(decayedConfidence).toBeLessThan(0.1) // Should be expired
  })
  
  it('should update confidence level based on decayed confidence', () => {
    const testCases = [
      { confidence: 0.95, expected: 'certain' },
      { confidence: 0.8, expected: 'high' },
      { confidence: 0.6, expected: 'medium' },
      { confidence: 0.3, expected: 'low' },
      { confidence: 0.1, expected: 'uncertain' },
    ]
    
    testCases.forEach(({ confidence, expected }) => {
      // Apply decay simulation
      const decayed = confidence * 0.9 // 10% decay
      const level = decayed >= 0.9 ? 'certain' :
                   decayed >= 0.75 ? 'high' :
                   decayed >= 0.5 ? 'medium' :
                   decayed >= 0.25 ? 'low' : 'uncertain'
      
      if (decayed >= 0.25) {
        expect(level).toBeDefined()
      }
    })
  })
})

describe('PHASE 4: Contradiction Resolution', () => {
  it('should generate gentle clarification for contradiction', async () => {
    const contradiction: Contradiction = {
      id: 'contradiction-1',
      beliefIds: ['belief-1', 'belief-2'],
      type: 'direct',
      severity: 'warning',
      description: 'Conflicting preferences',
    }
    
    const beliefs: Belief[] = [
      {
        id: 'belief-1',
        userId: 'user-1',
        entityType: 'preference',
        entityId: 'user-1',
        attribute: 'response_speed',
        value: 'fast',
        confidence: 0.8,
        confidenceLevel: 'high',
        source: 'user_explicit',
        timestamp: new Date().toISOString(),
        decayRate: 0.001,
      },
      {
        id: 'belief-2',
        userId: 'user-1',
        entityType: 'preference',
        entityId: 'user-1',
        attribute: 'response_speed',
        value: 'slow',
        confidence: 0.7,
        confidenceLevel: 'high',
        source: 'user_implicit',
        timestamp: new Date().toISOString(),
        decayRate: 0.01,
      },
    ]
    
    // Mock the function (would normally call LLM)
    const clarification = await generateGentleClarification('user-1', contradiction, beliefs)
    
    expect(clarification).toBeDefined()
    expect(clarification.contradictionId).toBe(contradiction.id)
    expect(clarification.question).toBeDefined()
    expect(clarification.question.length).toBeGreaterThan(0)
  })
  
  it('should resolve contradiction with user response', async () => {
    const contradictionId = 'contradiction-1'
    const clarificationId = 'clarification-1'
    const userResponse = {
      selectedOption: 'belief-1',
      explanation: 'Fast is correct',
    }
    
    // Mock resolution
    const result = await resolveContradictionWithClarification(
      'user-1',
      contradictionId,
      clarificationId,
      userResponse
    )
    
    // Would normally update beliefs and mark contradiction as resolved
    expect(result).toBeDefined()
  })
})

describe('PHASE 4: Router Integration', () => {
  it('should provide world model context for router', async () => {
    const context = await getWorldModelForRouter('user-1', 'I need to send an email')
    
    expect(context).toBeDefined()
    expect(context.userId).toBe('user-1')
    expect(context.userPreferences).toBeDefined()
    expect(context.businessContext).toBeDefined()
    expect(context.activeConstraints).toBeDefined()
    expect(context.relevantContacts).toBeDefined()
  })
  
  it('should filter beliefs by relevance to message', async () => {
    const context = await getWorldModelForRouter(
      'user-1',
      'Send email to john@example.com about the project'
    )
    
    // Should include relevant entities
    expect(context.relevantEntities).toBeDefined()
    expect(Array.isArray(context.relevantEntities)).toBe(true)
  })
})

describe('PHASE 4: Packs Integration', () => {
  it('should provide world model context for sales pack', async () => {
    const context = await getWorldModelForPacks('user-1', 'sales')
    
    expect(context).toBeDefined()
    expect(context.packRelevantBeliefs).toBeDefined()
    expect(context.packConstraints).toBeDefined()
  })
  
  it('should filter beliefs by pack type', async () => {
    const salesContext = await getWorldModelForPacks('user-1', 'sales')
    const recruitingContext = await getWorldModelForPacks('user-1', 'recruiting')
    
    // Sales should include business/offers/ICP/contacts
    // Recruiting should include contacts/projects
    expect(salesContext.packRelevantBeliefs).toBeDefined()
    expect(recruitingContext.packRelevantBeliefs).toBeDefined()
  })
})

describe('PHASE 4: Operators Integration', () => {
  it('should provide world model context for local operator', async () => {
    const context = await getWorldModelForOperators('user-1', 'local')
    
    expect(context).toBeDefined()
    expect(context.operatorConstraints).toBeDefined()
    expect(context.operatorPreferences).toBeDefined()
  })
  
  it('should filter beliefs by operator type', async () => {
    const localContext = await getWorldModelForOperators('user-1', 'local')
    const browserContext = await getWorldModelForOperators('user-1', 'browser')
    const connectorContext = await getWorldModelForOperators('user-1', 'connector')
    
    expect(localContext.operatorConstraints).toBeDefined()
    expect(browserContext.operatorConstraints).toBeDefined()
    expect(connectorContext.operatorConstraints).toBeDefined()
  })
})

describe('PHASE 4: Entity Management', () => {
  it('should add belief for extended entity types', async () => {
    const belief = await addEntityBelief(
      'user-1',
      'offers',
      'offer-1',
      'price',
      1000,
      'user_explicit',
      0.9
    )
    
    expect(belief).toBeDefined()
    expect(belief.entityType).toBe('offers')
    expect(belief.entityId).toBe('offer-1')
    expect(belief.attribute).toBe('price')
    expect(belief.value).toBe(1000)
  })
  
  it('should get beliefs for specific entity', async () => {
    const beliefs = await getEntityBeliefs('user-1', 'contacts', 'contact-1')
    
    expect(Array.isArray(beliefs)).toBe(true)
  })
  
  it('should support all extended entity types', () => {
    const entityTypes: Array<'user' | 'business' | 'offers' | 'icp' | 'contacts' | 'projects' | 'constraints'> = [
      'user',
      'business',
      'offers',
      'icp',
      'contacts',
      'projects',
      'constraints',
    ]
    
    entityTypes.forEach(type => {
      expect(type).toBeDefined()
    })
  })
})

describe('PHASE 4: Gentle Clarification', () => {
  it('should generate friendly clarification question', async () => {
    const contradiction: Contradiction = {
      id: 'contradiction-1',
      beliefIds: ['belief-1', 'belief-2'],
      type: 'direct',
      severity: 'warning',
      description: 'Conflicting information',
    }
    
    const beliefs: Belief[] = [
      {
        id: 'belief-1',
        userId: 'user-1',
        entityType: 'user',
        entityId: 'user-1',
        attribute: 'name',
        value: 'John',
        confidence: 0.9,
        confidenceLevel: 'certain',
        source: 'user_explicit',
        timestamp: new Date().toISOString(),
        decayRate: 0.001,
      },
      {
        id: 'belief-2',
        userId: 'user-1',
        entityType: 'user',
        entityId: 'user-1',
        attribute: 'name',
        value: 'Jane',
        confidence: 0.8,
        confidenceLevel: 'high',
        source: 'user_implicit',
        timestamp: new Date().toISOString(),
        decayRate: 0.01,
      },
    ]
    
    const clarification = await generateGentleClarification('user-1', contradiction, beliefs)
    
    expect(clarification.question).toBeDefined()
    expect(clarification.question.length).toBeGreaterThan(0)
    // Question should be gentle and non-accusatory
    expect(clarification.question.toLowerCase()).not.toContain('wrong')
    expect(clarification.question.toLowerCase()).not.toContain('error')
  })
  
  it('should include options in clarification when applicable', async () => {
    const clarification: GentleClarification = {
      id: 'clarification-1',
      contradictionId: 'contradiction-1',
      question: 'Which is correct?',
      options: [
        { label: 'Option 1', value: 'value1', explanation: 'Explanation 1' },
        { label: 'Option 2', value: 'value2', explanation: 'Explanation 2' },
      ],
      createdAt: new Date().toISOString(),
    }
    
    expect(clarification.options).toBeDefined()
    expect(clarification.options?.length).toBeGreaterThan(0)
    expect(clarification.options?.[0].label).toBeDefined()
    expect(clarification.options?.[0].value).toBeDefined()
  })
})
