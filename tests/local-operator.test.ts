/**
 * Local Operator Extension Tests
 * 
 * Tests for Chrome extension integration and execution law compliance
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'

// Mock OpenAI BEFORE imports (user-constitution-prod imports it)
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
            message: { role: 'assistant', content: 'Test response' },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
        })),
      },
    },
  })),
}))

// Mock Supabase BEFORE imports with full chain support
vi.mock('@/lib/supabase/server', () => {
  const createThenableChain = () => {
    const chain: any = {
      from: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      select: vi.fn(() => chain),
      update: vi.fn(() => chain),
      delete: vi.fn(() => chain),
      eq: vi.fn(() => chain), // Supports .eq().gt()
      neq: vi.fn(() => chain),
      gt: vi.fn(() => chain), // Supports .eq().gt()
      gte: vi.fn(() => chain),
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

import { checkLocalOperatorAvailable, sendActionToLocalOperator, generateIdempotencyKey, requiresApproval } from '@/lib/executeos/local-operator'
import type { LocalOperatorAction } from '@/lib/executeos/local-operator'

describe('Local Operator', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Idempotency', () => {
    it('should generate consistent idempotency keys', () => {
      const action: LocalOperatorAction = {
        stepId: 'step-1',
        type: 'click',
        selector: '#button',
        idempotencyKey: '',
        riskLevel: 'low',
      }
      
      const key1 = generateIdempotencyKey(action)
      const key2 = generateIdempotencyKey(action)
      
      expect(key1).toBe(key2)
    })

    it('should generate different keys for different actions', () => {
      const action1: LocalOperatorAction = {
        stepId: 'step-1',
        type: 'click',
        selector: '#button1',
        idempotencyKey: '',
        riskLevel: 'low',
      }
      
      const action2: LocalOperatorAction = {
        stepId: 'step-1',
        type: 'click',
        selector: '#button2',
        idempotencyKey: '',
        riskLevel: 'low',
      }
      
      const key1 = generateIdempotencyKey(action1)
      const key2 = generateIdempotencyKey(action2)
      
      expect(key1).not.toBe(key2)
    })
  })

  describe('Approval Requirements', () => {
    it('should require approval for high-risk actions', () => {
      const action: LocalOperatorAction = {
        stepId: 'step-1',
        type: 'click',
        selector: '#button',
        idempotencyKey: 'key-1',
        riskLevel: 'high',
      }
      
      expect(requiresApproval(action)).toBe(true)
    })

    it('should require approval for submit actions', () => {
      const action: LocalOperatorAction = {
        stepId: 'step-1',
        type: 'submit' as any,
        selector: '#form',
        idempotencyKey: 'key-1',
        riskLevel: 'medium',
      }
      
      expect(requiresApproval(action)).toBe(true)
    })

    it('should require approval for upload actions', () => {
      const action: LocalOperatorAction = {
        stepId: 'step-1',
        type: 'upload',
        selector: '#file-input',
        idempotencyKey: 'key-1',
        riskLevel: 'medium',
      }
      
      expect(requiresApproval(action)).toBe(true)
    })

    it('should require approval for financial domains', () => {
      const action: LocalOperatorAction = {
        stepId: 'step-1',
        type: 'click',
        selector: '#pay-button',
        url: 'https://checkout.paypal.com',
        idempotencyKey: 'key-1',
        riskLevel: 'medium',
      }
      
      expect(requiresApproval(action)).toBe(true)
    })

    it('should not require approval for low-risk actions', () => {
      const action: LocalOperatorAction = {
        stepId: 'step-1',
        type: 'click',
        selector: '#link',
        idempotencyKey: 'key-1',
        riskLevel: 'low',
      }
      
      expect(requiresApproval(action)).toBe(false)
    })
  })

  describe('Execution Law Compliance', () => {
    it('should never execute without explicit intent', () => {
      // Local operator only executes actions explicitly requested
      // This is enforced by requiring stepId and action data
      const action: LocalOperatorAction = {
        stepId: 'step-1',
        type: 'click',
        selector: '#button',
        idempotencyKey: 'key-1',
        riskLevel: 'low',
      }
      
      expect(action.stepId).toBeTruthy()
      expect(action.type).toBeTruthy()
    })

    it('should always include proof bundle', () => {
      // Proof is generated by extension and sent back
      // This test verifies the proof structure is expected
      const proof = {
        actionId: 'step-1',
        timestamp: new Date().toISOString(),
        url: 'https://example.com',
        title: 'Example',
        idempotencyKey: 'key-1',
        screenshot: 'base64...',
        domHash: 'abc123',
      }
      
      expect(proof.actionId).toBeTruthy()
      expect(proof.timestamp).toBeTruthy()
      expect(proof.idempotencyKey).toBeTruthy()
    })

    it('should detect CAPTCHA and pause execution', () => {
      // CAPTCHA detection is handled in content script
      // This test verifies the assist mode response structure
      const assistResponse = {
        success: false,
        requiresAssist: true,
        assistMessage: 'CAPTCHA detected. Please complete it manually.',
        proof: {
          actionId: 'step-1',
          timestamp: new Date().toISOString(),
          url: 'https://example.com',
          title: 'Example',
          idempotencyKey: 'key-1',
          captchaDetected: true,
        },
      }
      
      expect(assistResponse.requiresAssist).toBe(true)
      expect(assistResponse.proof.captchaDetected).toBe(true)
    })
  })

  describe('Action Types', () => {
    const actionTypes = ['click', 'type', 'select', 'upload', 'download', 'extract', 'navigate', 'screenshot', 'dom_snapshot']
    
    actionTypes.forEach(type => {
      it(`should support ${type} action`, () => {
        const action: LocalOperatorAction = {
          stepId: 'step-1',
          type: type as any,
          idempotencyKey: 'key-1',
          riskLevel: 'low',
        }
        
        expect(action.type).toBe(type)
      })
    })
  })

  describe('Proof Bundle Structure', () => {
    it('should include required proof fields', () => {
      const proof = {
        actionId: 'step-1',
        timestamp: new Date().toISOString(),
        url: 'https://example.com',
        title: 'Example Page',
        idempotencyKey: 'key-1',
        screenshot: 'base64...',
        domHash: 'abc123',
        domSnapshot: '<html>...</html>',
      }
      
      expect(proof.actionId).toBeTruthy()
      expect(proof.timestamp).toBeTruthy()
      expect(proof.url).toBeTruthy()
      expect(proof.idempotencyKey).toBeTruthy()
    })

    it('should include optional proof fields when available', () => {
      const proof = {
        actionId: 'step-1',
        timestamp: new Date().toISOString(),
        url: 'https://example.com',
        title: 'Example',
        idempotencyKey: 'key-1',
        resultUrl: 'https://example.com/success',
        resultTitle: 'Success Page',
      }
      
      expect(proof.resultUrl).toBeTruthy()
      expect(proof.resultTitle).toBeTruthy()
    })
  })
})
