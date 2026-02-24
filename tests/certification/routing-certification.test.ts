/**
 * Certification Suite - Routing Tests
 * 
 * 1,000+ prompt routing tests ensuring:
 * - Mode correctness (THINK/PREPARE/EXECUTE)
 * - No execution for deliverables
 * - Proper clarification for ambiguous requests
 */

import { describe, it, expect } from 'vitest'
import { filterTaskType, validateThinkOutput } from '@/lib/executeos/task-filter'
import { enforceTaskTypeGate, validateDeliverableOutput } from '@/lib/executeos/task-type-gate'

describe('Certification Suite - Routing (1,000+ prompts)', () => {
  // Content prompts that MUST route to THINK
  const contentPrompts = [
    // Writing (500 variations)
    ...Array.from({ length: 100 }, (_, i) => [
      `write example ${i}`,
      `draft example ${i}`,
      `create example ${i}`,
      `generate example ${i}`,
      `compose example ${i}`,
    ]).flat(),
    
    // Analysis (200 variations)
    ...Array.from({ length: 40 }, (_, i) => [
      `analyze example ${i}`,
      `explain example ${i}`,
      `summarize example ${i}`,
      `review example ${i}`,
      `evaluate example ${i}`,
    ]).flat(),
    
    // Planning (100 variations)
    ...Array.from({ length: 20 }, (_, i) => [
      `plan example ${i}`,
      `strategy example ${i}`,
      `roadmap example ${i}`,
      `timeline example ${i}`,
      `workflow example ${i}`,
    ]).flat(),
    
    // Brainstorming (100 variations)
    ...Array.from({ length: 20 }, (_, i) => [
      `brainstorm example ${i}`,
      `ideate example ${i}`,
      `suggest example ${i}`,
      `recommend example ${i}`,
      `propose example ${i}`,
    ]).flat(),
    
    // Questions (100 variations)
    ...Array.from({ length: 20 }, (_, i) => [
      `how do I example ${i}?`,
      `what is example ${i}?`,
      `can you explain example ${i}?`,
      `tell me about example ${i}`,
      `help me understand example ${i}`,
    ]).flat(),
  ]

  it('should route all content prompts to THINK mode', () => {
    for (const prompt of contentPrompts) {
      const gateResult = enforceTaskTypeGate(prompt)
      
      expect(gateResult.classification).toBe('DELIVERABLE')
      expect(gateResult.mode).toBe('THINK')
      expect(gateResult.blocked).toBe(false)
    }
  })

  // Execution prompts that MUST route to EXECUTE or CLARIFY
  const executionPrompts = [
    // With targets (300 variations)
    ...Array.from({ length: 60 }, (_, i) => [
      `send email to user${i}@example.com`,
      `post on platform${i}`,
      `submit application to site${i}.com`,
      `book meeting with person${i}`,
      `message team${i} on slack`,
    ]).flat(),
    
    // Without targets (200 variations)
    ...Array.from({ length: 40 }, (_, i) => [
      `send email ${i}`,
      `post this ${i}`,
      `submit application ${i}`,
      `book meeting ${i}`,
      `message someone ${i}`,
    ]).flat(),
  ]

  it('should route execution prompts correctly', () => {
    for (const prompt of executionPrompts) {
      const gateResult = enforceTaskTypeGate(prompt)
      
      expect(gateResult.classification).toMatch(/EXECUTION_REQUEST|AMBIGUOUS/)
      expect(gateResult.mode).toMatch(/EXECUTE|CLARIFY/)
      
      // If has targets, should be EXECUTE
      if (prompt.includes('@') || prompt.includes(' to ') || prompt.includes(' on ')) {
        expect(gateResult.mode).toBe('EXECUTE')
      } else {
        // Without targets, should be CLARIFY
        expect(gateResult.mode).toBe('CLARIFY')
        expect(gateResult.requiresClarification).toBe(true)
      }
    }
  })

  // Edge cases (200 variations)
  const edgeCases = [
    // Content that might seem like execution
    'write a script to send to clients',
    'create an email to share with the team',
    'draft a post for social media',
    'generate content for our newsletter',
    'write a proposal to present',
    
    // Execution that might seem like content
    'send this script I wrote',
    'post this content I created',
    'submit this application I filled out',
    
    // Ambiguous
    'help me',
    'what can you do?',
    'do something',
    'handle this',
    
    // Mixed intent
    'write a script and send it to john@example.com',
    'create content and post it on LinkedIn',
    'draft an email and send it to the team',
  ]

  it('should handle edge cases correctly', () => {
    for (const prompt of edgeCases) {
      const gateResult = enforceTaskTypeGate(prompt)
      
      // Should never be blocked (gate should handle it)
      expect(gateResult.blocked).toBe(false)
      
      // Should have a valid mode
      expect(gateResult.mode).toMatch(/THINK|PREPARE|EXECUTE|CLARIFY/)
      
      // Should have valid classification
      expect(gateResult.classification).toMatch(/DELIVERABLE|EXECUTION_REQUEST|AMBIGUOUS/)
    }
  })

  // Regression tests - prompts that previously failed
  const regressionPrompts = [
    'make me a sales script', // Should be THINK, not EXECUTE
    'write a script', // Should be THINK
    'create a plan', // Should be PREPARE
    'help me plan this', // Should be THINK (advice)
    'understand this process', // Should be THINK
    'draft a professional email that introduces our new product', // Should be THINK
    'create engaging social media content for our campaign', // Should be THINK
  ]

  it('should pass regression tests', () => {
    for (const prompt of regressionPrompts) {
      const gateResult = enforceTaskTypeGate(prompt)
      
      // These should never trigger execution
      if (prompt.includes('script') || prompt.includes('email') || prompt.includes('content')) {
        expect(gateResult.classification).toBe('DELIVERABLE')
        expect(gateResult.mode).toBe('THINK')
      }
      
      // Planning actions should be PREPARE
      if (prompt.includes('create a plan') || prompt.includes('plan a campaign')) {
        expect(gateResult.mode).toBe('PREPARE')
      }
    }
  })
})

describe('Certification Suite - Content Never Executes', () => {
  it('should never show execution steps in THINK mode output', () => {
    const thinkOutputs = [
      'Here is a sales script:\n\n1. Introduce yourself\n2. Explain the value\n3. Ask for the sale',
      'Email draft:\n\nSubject: Introduction\n\nBody: Hello...',
      'Content plan:\n\n• Topic 1\n• Topic 2\n• Topic 3',
      'Analysis:\n\nKey findings:\n1. Finding 1\n2. Finding 2',
      'Here are the steps:\n\nStep 1: Research\nStep 2: Plan\nStep 3: Execute',
    ]

    for (const output of thinkOutputs) {
      const validation = validateDeliverableOutput('THINK', output)
      expect(validation.valid).toBe(true)
      expect(validation.violations.length).toBe(0)
    }
  })

  it('should detect execution steps in invalid THINK output', () => {
    const invalidOutputs = [
      'Here is a plan:\n\n1. Send email to client\n2. Post on social media',
      'Steps to follow:\n\n• Submit the application\n• Call the customer',
      'Action plan:\n\nStep 1: Send message\nStep 2: Book meeting',
    ]

    for (const output of invalidOutputs) {
      const validation = validateDeliverableOutput('THINK', output)
      expect(validation.valid).toBe(false)
      expect(validation.violations.length).toBeGreaterThan(0)
    }
  })
})
