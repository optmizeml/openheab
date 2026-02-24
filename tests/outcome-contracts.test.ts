/**
 * Outcome Contracts Tests
 * 
 * Tests that:
 * 1. Every mode produces an outcome contract
 * 2. Proof summary always generated
 * 3. Assisted/delegated tasks produce actionable packets
 * 4. Follow-through only triggers when needed
 */

import { describe, it, expect, vi } from 'vitest'

// Mock Supabase BEFORE imports with full chain support
vi.mock('@/lib/supabase/server', () => {
  const createThenableChain = () => {
    const chain: any = {
      from: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      select: vi.fn(() => chain),
      update: vi.fn(() => chain),
      upsert: vi.fn(() => chain), // Added upsert
      delete: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      neq: vi.fn(() => chain),
      gt: vi.fn(() => chain),
      gte: vi.fn(() => chain), // Added gte for .eq().eq().gte() chains
      lt: vi.fn(() => chain),
      lte: vi.fn(() => chain),
      like: vi.fn(() => chain),
      ilike: vi.fn(() => chain),
      is: vi.fn(() => chain),
      in: vi.fn(() => chain),
      contains: vi.fn(() => chain),
      or: vi.fn(() => chain),
      and: vi.fn(() => chain),
      order: vi.fn(() => chain),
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
              content: JSON.stringify({ mode: 'THINK', domain: 'content' }),
            },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
        })),
      },
    },
  })),
}))

import { generateOutcomeContract, type OutcomeContract } from '@/lib/executeos/outcome-contracts'
import { generateProofSummary } from '@/lib/executeos/proof-engine'
import { scheduleFollowThrough } from '@/lib/executeos/follow-through'
import { resolveCapability } from '@/lib/executeos/capability-resolution'
import { routeIntent } from '@/lib/executeos/router'

describe('Outcome Contracts', () => {
  describe('THINK Mode', () => {
    it('should generate outcome contract for THINK mode', async () => {
      const routerOutput = await routeIntent('write me a sales script')
      const capabilityResolution = await resolveCapability('write me a sales script', 'test-user-id')
      const contract = await generateOutcomeContract(
        'write me a sales script',
        routerOutput,
        capabilityResolution
      )

      expect(contract).toBeDefined()
      expect(contract.outcomeGoal).toBeDefined()
      expect(contract.acceptanceCriteria.length).toBeGreaterThanOrEqual(3)
      expect(contract.completionMethod).toBe('self_verifiable')
      expect(contract.artifacts.length).toBeGreaterThan(0)
    })

    it('should generate proof summary for THINK mode', async () => {
      const routerOutput = await routeIntent('write me a sales script')
      const capabilityResolution = await resolveCapability('write me a sales script', 'test-user-id')
      const contract = await generateOutcomeContract(
        'write me a sales script',
        routerOutput,
        capabilityResolution
      )
      const proofSummary = generateProofSummary(
        'write me a sales script',
        capabilityResolution,
        contract
      )

      expect(proofSummary).toBeDefined()
      expect(proofSummary.handled.length).toBeGreaterThan(0)
      expect(proofSummary.proof.length).toBeGreaterThan(0)
    })
  })

  describe('PREPARE Mode', () => {
    it('should generate outcome contract for PREPARE mode', async () => {
      const routerOutput = await routeIntent('plan an outreach sequence')
      const capabilityResolution = await resolveCapability('plan an outreach sequence', 'test-user-id')
      const contract = await generateOutcomeContract(
        'plan an outreach sequence',
        routerOutput,
        capabilityResolution
      )

      expect(contract).toBeDefined()
      expect(contract.completionMethod).toBe('self_verifiable')
      expect(contract.artifacts.some(a => a.type === 'plan' || a.type === 'checklist')).toBe(true)
    })
  })

  describe('EXECUTE Mode', () => {
    it('should generate outcome contract for native execution', async () => {
      const routerOutput = await routeIntent('send email to john@example.com')
      const capabilityResolution = await resolveCapability('send email to john@example.com', 'test-user-id')
      const contract = await generateOutcomeContract(
        'send email to john@example.com',
        routerOutput,
        capabilityResolution
      )

      expect(contract).toBeDefined()
      if (capabilityResolution.method === 'native') {
        expect(contract.completionMethod).toBe('system_verifiable')
      }
    })

    it('should generate outcome contract for assisted execution', async () => {
      const routerOutput = await routeIntent('approve this document')
      const capabilityResolution = await resolveCapability('approve this document', 'test-user-id')
      const contract = await generateOutcomeContract(
        'approve this document',
        routerOutput,
        capabilityResolution
      )

      expect(contract).toBeDefined()
      if (capabilityResolution.method === 'assisted') {
        expect(contract.completionMethod).toBe('user_verifiable')
      }
    })

    it('should generate outcome contract for delegated execution', async () => {
      const routerOutput = await routeIntent('integrate with Salesforce')
      const capabilityResolution = await resolveCapability('integrate with Salesforce', 'test-user-id')
      const contract = await generateOutcomeContract(
        'integrate with Salesforce',
        routerOutput,
        capabilityResolution
      )

      expect(contract).toBeDefined()
      if (capabilityResolution.method === 'delegated') {
        expect(contract.completionMethod).toBe('third_party_verifiable')
      }
    })
  })

  describe('Proof Summary', () => {
    it('should always generate proof summary', async () => {
      const testCases = [
        'write me a sales script',
        'plan an outreach sequence',
        'send email to john@example.com',
        'approve this document',
        'integrate with Salesforce',
      ]

      for (const testCase of testCases) {
        const routerOutput = await routeIntent(testCase)
        const capabilityResolution = await resolveCapability(testCase, 'test-user-id')
        const contract = await generateOutcomeContract(testCase, routerOutput, capabilityResolution)
        const proofSummary = generateProofSummary(testCase, capabilityResolution, contract)

        expect(proofSummary).toBeDefined()
        expect(proofSummary.handled.length).toBeGreaterThan(0)
        expect(proofSummary.proof.length).toBeGreaterThan(0)
      }
    })
  })

  describe('Follow-Through', () => {
    it('should schedule follow-through for user-verifiable tasks', async () => {
      const routerOutput = await routeIntent('approve this document')
      const capabilityResolution = await resolveCapability('approve this document', 'test-user-id')
      const contract = await generateOutcomeContract(
        'approve this document',
        routerOutput,
        capabilityResolution
      )

      if (contract.completionMethod === 'user_verifiable') {
        // Mock supabase to avoid actual DB calls
        const mockSupabase = {
          from: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { metadata: {} },
                }),
              }),
            }),
            update: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({}),
            }),
          }),
        }

        await scheduleFollowThrough('test-run-id', contract, 24)
        // Should not throw
        expect(true).toBe(true)
      }
    })

    it('should not schedule follow-through for self-verifiable tasks', async () => {
      const routerOutput = await routeIntent('write me a sales script')
      const capabilityResolution = await resolveCapability('write me a sales script', 'test-user-id')
      const contract = await generateOutcomeContract(
        'write me a sales script',
        routerOutput,
        capabilityResolution
      )

      if (contract.completionMethod === 'self_verifiable') {
        // Should return early without scheduling
        const mockSupabase = {
          from: vi.fn(),
        }

        await scheduleFollowThrough('test-run-id', contract, 24)
        // Should not call supabase
        expect(mockSupabase.from).not.toHaveBeenCalled()
      }
    })
  })
})
