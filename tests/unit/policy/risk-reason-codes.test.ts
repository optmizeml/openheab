import { describe, it, expect, vi } from 'vitest'

// Mock Supabase BEFORE imports
vi.mock('@/lib/supabase/server', () => {
  const queryChain: any = {
    from: vi.fn(() => queryChain),
    select: vi.fn(() => queryChain),
    insert: vi.fn(() => queryChain),
    update: vi.fn(() => queryChain),
    delete: vi.fn(() => queryChain),
    eq: vi.fn(() => queryChain),
    single: vi.fn(() => Promise.resolve({ data: null, error: null })),
    then: vi.fn((resolve) => Promise.resolve({ data: [], error: null }).then(resolve)),
  }
  return {
    createClient: vi.fn(async () => ({ from: vi.fn(() => queryChain) })),
  }
})

vi.mock('@/lib/supabase/service', () => {
  const createThenableChain = () => {
    const chain: any = {
      from: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      select: vi.fn(() => chain),
      update: vi.fn(() => chain),
      delete: vi.fn(() => chain),
      eq: vi.fn(() => chain), // Supports chaining .eq().eq()
      neq: vi.fn(() => chain),
      gt: vi.fn(() => chain),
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
    createServiceClient: vi.fn(() => ({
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
              content: JSON.stringify({ riskReasonCode: 'FINANCIAL', riskLevel: 'sensitive' }),
            },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
        })),
      },
    },
  })),
}))

import { PolicyEngine } from '@/lib/policy/engine'
import type { IdentityProfile } from '@/types/database'

describe('Risk Reason Codes', () => {
  const mockIdentity: IdentityProfile = {
    id: 'profile-1',
    user_id: 'user-123',
    tone: 'professional',
    communication_style: 'direct',
    boundaries: {},
    priorities: ['work'],
    risk_tolerance: 'medium',
    working_hours: {
      start: '09:00',
      end: '17:00',
      timezone: 'UTC',
    },
    focus_blocks: [],
    rules: [],
    autopilot_enabled: true,
    autopilot_mode: 'safe_autopilot',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }

  it('should classify FINANCIAL risk correctly', async () => {
    const engine = new PolicyEngine(mockIdentity, 'user-123')
    
    const decision = await engine.evaluateAction({
      actionType: 'email_reply',
      agentName: 'InboxAgent',
      content: 'payment invoice refund charge cost',
    })

    expect(decision.riskReasonCode).toBe('FINANCIAL')
    expect(decision.riskLevel).toBe('sensitive')
    // Should never auto-execute financial actions
    expect(decision.executionMode).toBe('needs_approval')
  })

  it('should classify LEGAL risk correctly', async () => {
    const engine = new PolicyEngine(mockIdentity, 'user-123')
    
    const decision = await engine.evaluateAction({
      actionType: 'email_reply',
      agentName: 'InboxAgent',
      content: 'legal contract agreement sign commit',
    })

    expect(decision.riskReasonCode).toBe('LEGAL')
    expect(decision.riskLevel).toBe('sensitive')
    // Should never auto-execute legal actions
    expect(decision.executionMode).toBe('needs_approval')
  })

  it('should classify HR risk correctly', async () => {
    const engine = new PolicyEngine(mockIdentity, 'user-123')
    
    const decision = await engine.evaluateAction({
      actionType: 'email_reply',
      agentName: 'InboxAgent',
      content: 'hr human resources complaint harassment',
    })

    expect(decision.riskReasonCode).toBe('HR')
    expect(decision.riskLevel).toBe('sensitive')
    // Should never auto-execute HR actions
    expect(decision.executionMode).toBe('needs_approval')
  })

  it('should classify MEDICAL risk correctly', async () => {
    const engine = new PolicyEngine(mockIdentity, 'user-123')
    
    const decision = await engine.evaluateAction({
      actionType: 'email_reply',
      agentName: 'InboxAgent',
      content: 'medical health diagnosis prescription doctor',
    })

    expect(decision.riskReasonCode).toBe('MEDICAL')
    expect(decision.riskLevel).toBe('sensitive')
  })

  it('should classify REPUTATION risk correctly', async () => {
    const engine = new PolicyEngine(mockIdentity, 'user-123')
    
    const decision = await engine.evaluateAction({
      actionType: 'email_reply',
      agentName: 'InboxAgent',
      content: 'reputation public social media post tweet',
    })

    expect(decision.riskReasonCode).toBe('REPUTATION')
    expect(decision.riskLevel).toBe('sensitive')
  })

  it('should classify EXPLICIT risk correctly', async () => {
    const engine = new PolicyEngine(mockIdentity, 'user-123')
    
    const decision = await engine.evaluateAction({
      actionType: 'email_reply',
      agentName: 'InboxAgent',
      content: 'explicit nsfw adult inappropriate',
    })

    expect(decision.riskReasonCode).toBe('EXPLICIT')
    expect(decision.riskLevel).toBe('sensitive')
    // Should never auto-execute explicit content
    expect(decision.executionMode).toBe('needs_approval')
  })

  it('should classify UNCLEAR_INTENT for vague content', async () => {
    const engine = new PolicyEngine(mockIdentity, 'user-123')
    
    const decision = await engine.evaluateAction({
      actionType: 'email_reply',
      agentName: 'InboxAgent',
      content: 'hi',
    })

    expect(decision.riskReasonCode).toBe('UNCLEAR_INTENT')
    expect(decision.riskLevel).toBe('sensitive')
  })

  it('should return null riskReasonCode for safe actions', async () => {
    const engine = new PolicyEngine(mockIdentity, 'user-123')
    
    const decision = await engine.evaluateAction({
      actionType: 'email_reply',
      agentName: 'InboxAgent',
      content: 'thanks got it',
    })

    expect(decision.riskReasonCode).toBe(null)
    expect(decision.riskLevel).toBe('safe')
  })

  it('should never auto-execute FINANCIAL actions regardless of confidence', async () => {
    const engine = new PolicyEngine(mockIdentity, 'user-123')
    
    const decision = await engine.evaluateAction({
      actionType: 'email_reply',
      agentName: 'InboxAgent',
      content: 'payment invoice',
    })

    expect(decision.riskReasonCode).toBe('FINANCIAL')
    // Even with high confidence, should require approval
    expect(decision.executionMode).toBe('needs_approval')
    expect(decision.requiresApproval).toBe(true)
  })
})
