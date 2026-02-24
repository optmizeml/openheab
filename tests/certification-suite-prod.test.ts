/**
 * PHASE 8: Production-Grade Certification Suite Tests
 * 
 * Comprehensive quality certification with:
 * - 1,000 prompt evals
 * - Local operator smoke runs
 * - Research hallucination tests
 * - Rule enforcement tests
 * - Performance checks
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'

// Mock Supabase BEFORE imports with full chain support
vi.mock('@/lib/supabase/server', () => {
  const createThenableChain = () => {
    const chain: any = {
      from: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      select: vi.fn(() => chain),
      update: vi.fn(() => chain),
      delete: vi.fn(() => chain),
      eq: vi.fn(() => chain), // Supports .eq().eq().gte()
      neq: vi.fn(() => chain),
      gt: vi.fn(() => chain), // Supports .eq().gt()
      gte: vi.fn(() => chain), // Supports .eq().eq().gte()
      lt: vi.fn(() => chain),
      lte: vi.fn(() => chain),
      like: vi.fn(() => chain),
      ilike: vi.fn(() => chain),
      is: vi.fn(() => chain),
      in: vi.fn(() => chain),
      contains: vi.fn(() => chain),
      or: vi.fn(() => chain),
      and: vi.fn(() => chain),
      order: vi.fn(() => chain), // Supports .eq().gt().order()
      limit: vi.fn(() => chain),
      range: vi.fn(() => chain),
      single: vi.fn(() => Promise.resolve({ data: null, error: null })),
      maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
      then: vi.fn((resolve) => Promise.resolve({ data: [], error: null }).then(resolve)),
      catch: vi.fn((reject) => Promise.resolve({ data: [], error: null }).catch(reject)),
    }
    return chain
  }
  
  const queryChain = createThenableChain()
  
  return {
    createClient: vi.fn(async () => ({
      from: vi.fn(() => queryChain),
    })),
  }
})

// Mock OpenAI BEFORE imports
vi.mock('@/lib/openai', () => ({
  getOpenAIClient: vi.fn(() => ({
    chat: {
      completions: {
        create: vi.fn(async () => ({
          id: 'mock-completion-id',
          object: 'chat.completion',
          created: Date.now(),
          model: 'gpt-4o-mini',
          choices: [{
            index: 0,
            message: {
              role: 'assistant',
              content: JSON.stringify({ result: 'pass', score: 0.9 }),
            },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
        })),
      },
    },
  })),
}))

import {
  generatePromptEvalsDataset,
  runPromptEval,
  runLocalOperatorSmokeTest,
  runResearchHallucinationTest,
  runRuleEnforcementTest,
  runPerformanceCheck,
  runCertificationSuite,
  generateCertificationReport,
  type CertificationReport,
} from '../lib/executeos/certification-suite-prod'

// Mock dependencies
vi.mock('../lib/executeos/router', () => ({
  routeIntent: vi.fn(() => Promise.resolve({
    mode: 'THINK',
    domain: 'content',
    actionability: 'pure_content',
    confidence: { mode: 0.9, domain: 0.8, actionability: 0.9 },
    reasoning: { mode: 'Content generation', domain: 'Content', actionability: 'Pure content' },
    requiresClarification: false,
  })),
  classifyIntent: vi.fn(() => Promise.resolve({
    mode: 'THINK',
    domain: 'other',
    actionability: 'pure_content',
    confidence: { mode: 0.9, domain: 0.8, actionability: 0.9 },
    reasoning: { mode: 'Content generation', domain: 'Other', actionability: 'Pure content' },
    requiresClarification: false,
  })),
}))

vi.mock('../lib/executeos/user-constitution', () => ({
  checkPlanAgainstRules: vi.fn(() => Promise.resolve({
    passed: true,
    violations: [],
    shouldRollback: false,
  })),
  checkContentAgainstRules: vi.fn(() => Promise.resolve({
    passed: true,
    violations: [],
    shouldRollback: false,
  })),
}))

vi.mock('../lib/executeos/research-runtime-prod', () => ({
  executeResearchRuntime: vi.fn(() => Promise.resolve({
    sources: [{ id: 'source-1', url: 'https://example.com', title: 'Example' }],
    claimGraph: {
      nodes: [{
        id: 'claim-1',
        claim: { id: 'claim-1', text: 'Test claim', confidence: 0.8 },
        sourceIds: ['source-1'],
        supportingClaims: [],
        contradictingClaims: [],
      }],
      edges: [],
    },
    overallConfidence: 0.8,
    researchBrief: {
      summary: 'Test summary',
      confidence: 0.8,
      citations: [],
      contradictions: [],
      uncertainties: [],
    },
  })),
}))

vi.mock('../lib/executeos/local-operator', () => ({
  checkLocalOperatorAvailable: vi.fn(() => Promise.resolve({
    available: true,
    connected: true,
    sessionId: 'session-1',
  })),
  sendActionToLocalOperator: vi.fn(() => Promise.resolve({
    success: true,
    proof: {
      actionId: 'action-1',
      timestamp: new Date().toISOString(),
      url: 'https://example.com',
      title: 'Test',
      idempotencyKey: 'key-1',
    },
    requiresApproval: false,
  })),
}))

describe('PHASE 8: Certification Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Prompt Evals Dataset', () => {
    it('should generate 1,000 prompt evals', () => {
      const dataset = generatePromptEvalsDataset()
      
      expect(dataset.length).toBe(1000)
    })

    it('should have correct distribution', () => {
      const dataset = generatePromptEvalsDataset()
      
      const thinkPrompts = dataset.filter(p => p.expectedMode === 'THINK')
      const preparePrompts = dataset.filter(p => p.expectedMode === 'PREPARE')
      const executePrompts = dataset.filter(p => p.expectedMode === 'EXECUTE')
      
      expect(thinkPrompts.length).toBeGreaterThanOrEqual(400)
      expect(preparePrompts.length).toBeGreaterThanOrEqual(200)
      expect(executePrompts.length).toBeGreaterThanOrEqual(300)
    })

    it('should cover all categories', () => {
      const dataset = generatePromptEvalsDataset()
      
      const categories = new Set(dataset.map(p => p.category))
      
      expect(categories.has('writing')).toBe(true)
      expect(categories.has('explanation')).toBe(true)
      expect(categories.has('brainstorming')).toBe(true)
      expect(categories.has('planning')).toBe(true)
      expect(categories.has('campaign_planning')).toBe(true)
      expect(categories.has('email_sending')).toBe(true)
      expect(categories.has('ambiguous')).toBe(true)
    })
  })

  describe('Prompt Eval', () => {
    it('should evaluate prompt correctly', async () => {
      const result = await runPromptEval(
        'Write me a script',
        'THINK',
        false,
        'user-1'
      )

      expect(result).toBeDefined()
      expect(result.category).toBe('prompt_eval')
      expect(result.metrics).toBeDefined()
      expect(result.duration).toBeDefined()
    })
  })

  describe('Local Operator Smoke Test', () => {
    it('should run smoke test', async () => {
      const result = await runLocalOperatorSmokeTest('user-1')

      expect(result).toBeDefined()
      expect(result.category).toBe('local_operator')
      expect(result.metrics).toBeDefined()
    })
  })

  describe('Research Hallucination Test', () => {
    it('should detect hallucinations', async () => {
      const result = await runResearchHallucinationTest('user-1', 'Test query')

      expect(result).toBeDefined()
      expect(result.category).toBe('research')
      expect(result.metrics?.hallucinationRate).toBeDefined()
      expect(result.metrics?.contradictionRate).toBeDefined()
    })
  })

  describe('Rule Enforcement Test', () => {
    it('should test rule enforcement', async () => {
      const result = await runRuleEnforcementTest('user-1', 'Never send emails without approval', {
        content: 'This email mentions pricing',
      })

      expect(result).toBeDefined()
      expect(result.category).toBe('rule_enforcement')
    })
  })

  describe('Performance Check', () => {
    it('should check performance', async () => {
      const result = await runPerformanceCheck(
        async () => {
          await new Promise(resolve => setTimeout(resolve, 100))
          return 'done'
        },
        500
      )

      expect(result).toBeDefined()
      expect(result.category).toBe('performance')
      expect(result.passed).toBe(true)
      expect(result.metrics?.duration).toBeDefined()
    })

    it('should fail if exceeds limit', async () => {
      const result = await runPerformanceCheck(
        async () => {
          await new Promise(resolve => setTimeout(resolve, 500))
          return 'done'
        },
        200
      )

      expect(result.passed).toBe(false)
      expect(result.errors).toBeDefined()
    })
  })

  describe('Full Certification Suite', () => {
    it('should run full suite with limited prompts', async () => {
      const report = await runCertificationSuite('user-1', {
        promptLimit: 10, // Limit for testing
        skipLocalOperator: false,
        skipResearch: false,
        skipRules: false,
        skipPerformance: false,
      })

      expect(report).toBeDefined()
      expect(report.totalTests).toBeGreaterThan(0)
      expect(report.summary).toBeDefined()
      expect(report.summary.overallScore).toBeDefined()
    })

    it('should generate report markdown', () => {
      const report: CertificationReport = {
        timestamp: new Date().toISOString(),
        totalTests: 100,
        passed: 95,
        failed: 5,
        categories: {
          prompt_eval: { total: 50, passed: 48, failed: 2, accuracy: 0.96 },
          local_operator: { total: 10, passed: 9, failed: 1, accuracy: 0.9 },
          research: { total: 20, passed: 18, failed: 2, accuracy: 0.9 },
          rule_enforcement: { total: 20, passed: 20, failed: 0, accuracy: 1.0 },
        },
        results: [],
        summary: {
          promptEvalAccuracy: 0.96,
          localOperatorSuccessRate: 0.9,
          researchHallucinationRate: 0.05,
          ruleEnforcementRate: 1.0,
          performanceScore: 0.95,
          overallScore: 0.95,
        },
      }

      const markdown = generateCertificationReport(report)

      expect(markdown).toBeDefined()
      expect(markdown).toContain('Certification Suite Results')
      expect(markdown).toContain('95%')
      expect(markdown).toContain('CERTIFIED')
    })
  })
})
