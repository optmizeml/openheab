/**
 * PHASE 5: Production-Grade User Constitution Tests
 * 
 * Tests for:
 * - Rule enforcement in router, planner, capability runner, local operator
 * - Violation detection with rollback, apology, fix confirmation
 * - Rule patterns and parsing
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  checkRouterAgainstRules,
  checkPlannerAgainstRules,
  checkCapabilityAgainstRules,
  checkLocalOperatorAgainstRules,
  handleViolation,
  parseRuleFromText,
  RULE_PATTERNS,
  type ViolationHandling,
} from '../lib/executeos/user-constitution-prod'
import type { RouterOutput } from '../lib/executeos/router'
import { makeExecutionPlan, makePlanStep, canonicalToRouterOutput, makeRouterOutput } from './helpers/canonical'
import type { ExecutionPlanCanonical } from '@/lib/executeos/types/canonical'
import type { UserRule, RuleViolation } from '../lib/executeos/user-constitution'

// Mock Supabase with full chain support
vi.mock('@/lib/supabase/server', () => {
  const createThenableChain = () => {
    const chain: any = {
      from: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      select: vi.fn(() => chain),
      update: vi.fn(() => chain),
      delete: vi.fn(() => chain),
      eq: vi.fn(() => chain), // Supports chaining .eq().eq().gte()
      neq: vi.fn(() => chain),
      gt: vi.fn(() => chain), // Supports chaining .eq().gt()
      gte: vi.fn(() => chain), // Supports chaining .eq().eq().gte()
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
  
  const mockSupabase: any = {
    from: vi.fn(() => queryChain),
    order: queryChain.order,
    insert: queryChain.insert,
    select: queryChain.select,
    update: queryChain.update,
    delete: queryChain.delete,
  }
  
  return {
    createClient: vi.fn(async () => mockSupabase),
    mockSupabase, // Export for use in tests
  }
})

// Get mockSupabase for use in tests
let mockSupabase: any

vi.mock('@/lib/openai', () => ({
  getOpenAIClient: vi.fn(() => ({
    chat: {
      completions: {
        create: vi.fn(() => Promise.resolve({
          choices: [{
            message: {
              content: 'Rule violation has been fixed.',
            },
          }],
        })),
      },
    },
  })),
}))

describe('PHASE 5: Router Rule Enforcement', () => {
  beforeEach(async () => {
    const { createClient } = await import('@/lib/supabase/server')
    const client = await createClient()
    mockSupabase = (client as any)
  })

  it('should detect violation when router routes to EXECUTE without approval', async () => {
    const routerOutput: RouterOutput = {
      mode: 'EXECUTE',
      domain: 'other',
      actionability: 'requires_external_action',
      confidence: { mode: 0.9, domain: 0.9, actionability: 0.9 },
      reasoning: { mode: 'Execution mode', domain: 'Other', actionability: 'Requires external action' },
      requiresClarification: false,
    }

    mockSupabase.order.mockResolvedValueOnce({
      data: [{
        id: 'rule-1',
        user_id: 'user-1',
        rule_text: 'Never send emails without approval',
        category: 'execution',
        priority: 'critical',
        enabled: true,
        version: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        trigger_count: 0,
      }],
      error: null,
    })

    const result = await checkRouterAgainstRules('user-1', routerOutput, 'send email to john@example.com')

    expect(result.passed).toBe(false)
    expect(result.violations.length).toBeGreaterThan(0)
    expect(result.shouldRollback).toBe(true)
    expect(result.apologyMessage).toBeDefined()
  })

  it('should pass when router requires clarification', async () => {
    const routerOutput: RouterOutput = {
      mode: 'EXECUTE',
      domain: 'other',
      actionability: 'requires_external_action',
      confidence: { mode: 0.9, domain: 0.9, actionability: 0.9 },
      reasoning: { mode: 'Execution mode', domain: 'Other', actionability: 'Requires external action' },
      requiresClarification: true,
      clarificationQuestion: 'Who should receive this email?',
    }

    mockSupabase.order.mockResolvedValueOnce({
      data: [{
        id: 'rule-1',
        user_id: 'user-1',
        rule_text: 'Never send emails without approval',
        category: 'execution',
        priority: 'critical',
        enabled: true,
        version: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        trigger_count: 0,
      }],
      error: null,
    })

    const result = await checkRouterAgainstRules('user-1', routerOutput, 'send email')

    // Should pass because clarification is required
    expect(result.passed).toBe(true)
  })
})

describe('PHASE 5: Planner Rule Enforcement', () => {
  it('should detect violation when plan includes email step without approval', async () => {
    const plan = makeExecutionPlan({
      steps: [
        makePlanStep({
          id: '1',
          title: 'Send email to client',
          description: 'Send email to client',
          kind: 'external_action',
          risk: 'medium',
          requiresApproval: false,
          action: {
            type: 'email.send',
            payload: {},
          },
        }),
      ],
      requiredIntegrations: ['gmail'],
      canExecuteFully: true,
      simulationCount: 0,
    })

    const routerOutput: RouterOutput = {
      mode: 'EXECUTE',
      domain: 'other',
      actionability: 'requires_external_action',
      confidence: { mode: 0.9, domain: 0.9, actionability: 0.9 },
      reasoning: { mode: 'Execution mode', domain: 'Other', actionability: 'Requires external action' },
      requiresClarification: false,
    }

    mockSupabase.order.mockResolvedValueOnce({
      data: [{
        id: 'rule-1',
        user_id: 'user-1',
        rule_text: 'Never send emails without approval',
        category: 'execution',
        priority: 'critical',
        enabled: true,
        version: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        trigger_count: 0,
      }],
      error: null,
    })

    const result = await checkPlannerAgainstRules('user-1', plan, routerOutput)

    expect(result.passed).toBe(false)
    expect(result.violations.length).toBeGreaterThan(0)
    expect(result.shouldRollback).toBe(true)
  })

  it('should pass when plan step requires approval', async () => {
    const plan = makeExecutionPlan({
      steps: [
        makePlanStep({
          id: '1',
          title: 'Send email to client',
          description: 'Send email to client',
          kind: 'external_action',
          risk: 'medium',
          requiresApproval: true,
          action: {
            type: 'email.send',
            payload: {},
          },
        }),
      ],
      requiredIntegrations: ['gmail'],
      canExecuteFully: true,
      simulationCount: 0,
    })

    const routerOutput: RouterOutput = {
      mode: 'EXECUTE',
      domain: 'other',
      actionability: 'requires_external_action',
      confidence: { mode: 0.9, domain: 0.9, actionability: 0.9 },
      reasoning: { mode: 'Execution mode', domain: 'Other', actionability: 'Requires external action' },
      requiresClarification: false,
    }

    mockSupabase.order.mockResolvedValueOnce({
      data: [{
        id: 'rule-1',
        user_id: 'user-1',
        rule_text: 'Never send emails without approval',
        category: 'execution',
        priority: 'critical',
        enabled: true,
        version: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        trigger_count: 0,
      }],
      error: null,
    })

    const result = await checkPlannerAgainstRules('user-1', plan, routerOutput)

    // Should pass because approval is required
    expect(result.passed).toBe(true)
  })
})

describe('PHASE 5: Capability Runner Rule Enforcement', () => {
  it('should detect violation when email.send called without approval', async () => {
    const action = {
      to: 'john@example.com',
      subject: 'Test',
      body: 'Test body',
      approved: false,
    }

    mockSupabase.order.mockResolvedValueOnce({
      data: [{
        id: 'rule-1',
        user_id: 'user-1',
        rule_text: 'Never send emails without approval',
        category: 'execution',
        priority: 'critical',
        enabled: true,
        version: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        trigger_count: 0,
      }],
      error: null,
    })

    const result = await checkCapabilityAgainstRules('user-1', 'email.send', action)

    expect(result.passed).toBe(false)
    expect(result.violations.length).toBeGreaterThan(0)
    expect(result.shouldRollback).toBe(true)
  })

  it('should pass when action is approved', async () => {
    const action = {
      to: 'john@example.com',
      subject: 'Test',
      body: 'Test body',
      approved: true,
    }

    mockSupabase.order.mockResolvedValueOnce({
      data: [{
        id: 'rule-1',
        user_id: 'user-1',
        rule_text: 'Never send emails without approval',
        category: 'execution',
        priority: 'critical',
        enabled: true,
        version: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        trigger_count: 0,
      }],
      error: null,
    })

    const result = await checkCapabilityAgainstRules('user-1', 'email.send', action)

    expect(result.passed).toBe(true)
  })
})

describe('PHASE 5: Local Operator Rule Enforcement', () => {
  it('should detect violation when submit action without approval', async () => {
    const action = {
      type: 'submit',
      selector: 'button[type="submit"]',
      approved: false,
      riskLevel: 'medium',
    }

    mockSupabase.order.mockResolvedValueOnce({
      data: [{
        id: 'rule-1',
        user_id: 'user-1',
        rule_text: 'Never send emails without approval',
        category: 'execution',
        priority: 'critical',
        enabled: true,
        version: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        trigger_count: 0,
      }],
      error: null,
    })

    const result = await checkLocalOperatorAgainstRules('user-1', action)

    expect(result.passed).toBe(false)
    expect(result.violations.length).toBeGreaterThan(0)
    expect(result.shouldRollback).toBe(true)
  })
})

describe('PHASE 5: Violation Handling', () => {
  it('should handle violation with rollback, apology, fix confirmation', async () => {
    const violation: RuleViolation = {
      ruleId: 'rule-1',
      ruleText: 'Never send emails without approval',
      violationType: 'execution',
      severity: 'critical',
      context: 'Email send capability called without approval',
      detectedAt: new Date().toISOString(),
    }

    mockSupabase.insert.mockResolvedValueOnce({ data: null, error: null })

    const handling = await handleViolation('user-1', violation, {
      capabilityId: 'email.send',
      action: { to: 'john@example.com' },
    })

    expect(handling.rollbackPerformed).toBe(true)
    expect(handling.apologyMessage).toBeDefined()
    expect(handling.fixConfirmation).toBeDefined()
    expect(handling.requiresUserConfirmation).toBe(true)
  })
})

describe('PHASE 5: Rule Parsing', () => {
  it('should parse "never send without approval" rule', () => {
    const result = parseRuleFromText('Never send emails without approval')
    
    expect(result).toBeDefined()
    expect(result?.category).toBe('execution')
    expect(result?.priority).toBe('critical')
  })

  it('should parse "never outreach in my name" rule', () => {
    const result = parseRuleFromText('Never outreach in my name')
    
    expect(result).toBeDefined()
    expect(result?.category).toBe('execution')
    expect(result?.priority).toBe('critical')
  })

  it('should parse "always keep tone direct" rule', () => {
    const result = parseRuleFromText('Always keep tone direct')
    
    expect(result).toBeDefined()
    expect(result?.category).toBe('tone')
    expect(result?.priority).toBe('high')
  })

  it('should parse "never mention pricing" rule', () => {
    const result = parseRuleFromText('Never mention pricing')
    
    expect(result).toBeDefined()
    expect(result?.category).toBe('content')
    expect(result?.priority).toBe('high')
  })
})

describe('PHASE 5: Rule Patterns', () => {
  it('should have correct patterns for known rules', () => {
    expect(RULE_PATTERNS['never send without approval']).toBeDefined()
    expect(RULE_PATTERNS['never send without approval'].category).toBe('execution')
    expect(RULE_PATTERNS['never send without approval'].priority).toBe('critical')

    expect(RULE_PATTERNS['never outreach in my name']).toBeDefined()
    expect(RULE_PATTERNS['never outreach in my name'].category).toBe('execution')
    expect(RULE_PATTERNS['never outreach in my name'].priority).toBe('critical')

    expect(RULE_PATTERNS['always keep tone direct']).toBeDefined()
    expect(RULE_PATTERNS['always keep tone direct'].category).toBe('tone')
    expect(RULE_PATTERNS['always keep tone direct'].priority).toBe('high')

    expect(RULE_PATTERNS['never mention pricing']).toBeDefined()
    expect(RULE_PATTERNS['never mention pricing'].category).toBe('content')
    expect(RULE_PATTERNS['never mention pricing'].priority).toBe('high')
  })
})
