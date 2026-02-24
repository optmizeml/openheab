/**
 * V9 — Command Pipeline Tests
 * Ensure deterministic outcomes and no step leaks
 */

import { describe, it, expect, beforeEach } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { planTaskExecution } from '@/lib/operator/v9-command-pipeline'
import type { CommandProposal } from '@/lib/agent/proposal-types'
import type { CompiledIntent } from '@/lib/intents/compiler'

describe('V9 Command Pipeline', () => {
  const mockSupabase = {} as SupabaseClient
  const mockOrgId = 'test-org-id'
  const mockCommandId = 'test-command-id'
  
  const baseInput = {
    text: 'test command',
    compiledIntent: {
      confidence_score: 0.9,
      risk_category: 'low',
      subject_candidates: [],
      requires_input: false,
    } as CompiledIntent,
    proposal: {
      goal: 'Test goal',
      subject: null,
      systems: [],
      risk_level: 'low',
      approval_mode: 'auto',
      steps: [],
      notes: [],
    } as CommandProposal,
    orgId: mockOrgId,
    orgState: {
      hasConnectors: false,
      hasBrowser: false,
      hasRuntime: false,
    },
    commandId: mockCommandId,
  }
  
  it('returns clarify outcome when requires_input', async () => {
    const result = await planTaskExecution(mockSupabase, {
      ...baseInput,
      compiledIntent: {
        ...baseInput.compiledIntent,
        requires_input: true,
      },
    })
    
    expect(result.outcome).toBe('clarify')
    expect(result.questions).toBeDefined()
    expect(result.questions?.length).toBeLessThanOrEqual(2)
  })
  
  it('returns connect_required when system missing', async () => {
    const result = await planTaskExecution(mockSupabase, {
      ...baseInput,
      compiledIntent: {
        ...baseInput.compiledIntent,
        subject_candidates: [{ subject_type: 'gmail', subject_fingerprint: 'test', subject_hash: 'hash' }],
      },
      orgState: {
        ...baseInput.orgState,
        hasConnectors: false,
      },
    })
    
    expect(result.outcome).toBe('connect_required')
    expect(result.cta_url).toBeDefined()
    expect(result.cta_text).toBeDefined()
  })
  
  it('returns continue_on_device when browser needed but not paired', async () => {
    const result = await planTaskExecution(mockSupabase, {
      ...baseInput,
      proposal: {
        ...baseInput.proposal,
        steps: [{ actionKey: 'browser_click', payload: {}, plane_hint: 'browser' }],
      },
      orgState: {
        ...baseInput.orgState,
        hasBrowser: false,
      },
    })
    
    expect(result.outcome).toBe('continue_on_device')
    expect(result.resume_url).toBeDefined()
    expect(result.handoff_code).toBeDefined()
  })
  
  it('returns approval_required for high risk actions', async () => {
    const result = await planTaskExecution(mockSupabase, {
      ...baseInput,
      proposal: {
        ...baseInput.proposal,
        risk_level: 'high',
        approval_mode: 'always_confirm',
      },
    })
    
    expect(result.outcome).toBe('approval_required')
    expect(result.approval_id).toBeDefined()
  })
  
  it('never returns plan steps in response', async () => {
    const result = await planTaskExecution(mockSupabase, baseInput)
    
    // Ensure no step data leaks
    expect(result).not.toHaveProperty('steps')
    expect(result).not.toHaveProperty('plan')
    expect(result).not.toHaveProperty('payload')
  })
})
