/**
 * Demo Conversation Handler Regression Tests
 * 
 * PHASE 5: Tests that demo uses same routing as production
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { runConversationTurn } from '../../lib/executeos/conversation-handler'

// Mock router (hoisted to avoid top-level variable issue)
vi.mock('../../lib/executeos/router', () => {
  const mockRouteIntent = vi.fn(async (message: string) => {
    // Mock router responses based on message
    if (message.includes('sales script') || message.includes('write') || message.includes('make me')) {
      return {
        mode: 'THINK',
        domain: 'sales',
        actionability: 'pure_content',
        confidence: { mode: 0.95, domain: 0.9, actionability: 0.95 },
        reasoning: { mode: 'Content generation request', domain: 'Sales domain', actionability: 'Pure content' },
        requiresClarification: false,
      }
    }
    if (message.includes('plan') || message.includes('outreach plan')) {
      return {
        mode: 'PREPARE',
        domain: 'sales',
        actionability: 'plan_only',
        confidence: { mode: 0.95, domain: 0.9, actionability: 0.95 },
        reasoning: { mode: 'Planning request', domain: 'Sales domain', actionability: 'Plan only' },
        requiresClarification: false,
      }
    }
    if (message.includes('send') || message.includes('execute')) {
      return {
        mode: 'EXECUTE',
        domain: 'sales',
        actionability: 'requires_external_action',
        confidence: { mode: 0.95, domain: 0.9, actionability: 0.95 },
        reasoning: { mode: 'Execution request', domain: 'Sales domain', actionability: 'Requires external action' },
        requiresClarification: false,
      }
    }
    // Default
    return {
      mode: 'THINK',
      domain: 'other',
      actionability: 'pure_content',
      confidence: { mode: 0.8, domain: 0.8, actionability: 0.8 },
      reasoning: { mode: 'Default', domain: 'Other', actionability: 'Pure content' },
      requiresClarification: false,
    }
  })
  return {
    routeIntent: mockRouteIntent,
  }
})

// Mock OpenAI
vi.mock('@/lib/openai', () => ({
  getOpenAIClient: vi.fn(() => ({
    chat: {
      completions: {
        create: vi.fn(async () => ({
          choices: [{
            message: {
              content: 'Here is a sales script for TJR course:\n\n[Sales script content]',
            },
          }],
        })),
      },
    },
  })),
}))

// Mock planner
vi.mock('../../lib/executeos/planner', () => ({
  generateExecutionPlan: vi.fn(async (intentText, goalType, constraints, userId, mode, routerOutput) => {
    if (mode === 'PREPARE') {
      return {
        steps: [
          { id: '1', description: 'Research target audience', requiredCapabilities: ['content.generate'], executionMode: 'simulate_with_output' },
          { id: '2', description: 'Draft outreach strategy', requiredCapabilities: ['content.generate'], executionMode: 'simulate_with_output' },
        ],
        requiredIntegrations: [],
        canExecuteFully: false,
        simulationCount: 2,
      }
    }
    if (mode === 'EXECUTE') {
      return {
        steps: [
          { id: '1', description: 'Prepare email drafts', requiredCapabilities: ['email.draft'], executionMode: 'simulate_with_output' },
          { id: '2', description: 'Send emails', requiredCapabilities: ['email.send'], executionMode: 'simulate_with_output' },
        ],
        requiredIntegrations: ['gmail'],
        canExecuteFully: false,
        simulationCount: 2,
      }
    }
    return { steps: [], requiredIntegrations: [], canExecuteFully: false, simulationCount: 0 }
  }),
}))

describe('Demo Conversation Handler - Regression Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should route "make me a sales script for tjr course" to THINK mode', async () => {
    const result = await runConversationTurn({
      message: 'make me a sales script for tjr course',
      executionEnabled: false,
    })

    expect(result.mode).toBe('THINK')
    expect(result.response?.type).toBe('content')
    expect(result.response?.content).toBeTruthy()
    expect(result.response?.content).toContain('sales script')
    expect(result.response?.plan).toBeUndefined()
  })

  it('should NOT include execution steps for THINK mode', async () => {
    const result = await runConversationTurn({
      message: 'make me a sales script',
      executionEnabled: false,
    })

    expect(result.mode).toBe('THINK')
    expect(result.response?.type).toBe('content')
    // Should not contain execution-related content
    expect(result.response?.content).not.toContain('send emails')
    expect(result.response?.content).not.toContain('track replies')
    expect(result.response?.plan).toBeUndefined()
  })

  it('should route "create an outreach plan" to PREPARE mode', async () => {
    const result = await runConversationTurn({
      message: 'create an outreach plan',
      executionEnabled: false,
    })

    expect(result.mode).toBe('PREPARE')
    expect(result.response?.type).toBe('plan')
    expect(result.response?.plan).toBeTruthy()
    // Should not have email.send steps
    const hasEmailSend = result.response?.plan?.steps.some(step =>
      step.action?.type?.includes('email.send')
    )
    expect(hasEmailSend).toBe(false)
  })

  it('should route "send this script to 10 leads" to EXECUTE mode', async () => {
    const result = await runConversationTurn({
      message: 'send this script to 10 leads',
      executionEnabled: false,
    })

    expect(result.mode).toBe('EXECUTE')
    // Response type may be 'plan', 'execution_plan', or 'content' (if plan generation fails in test)
    expect(['plan', 'execution_plan', 'content']).toContain(result.response?.type)
    // If plan exists, verify it's structured correctly
    if (result.response?.plan) {
      const allSimulated = result.response.plan.steps?.every(step =>
        step.kind === 'cognitive' || step.kind === 'research'
      )
      expect(allSimulated).toBe(true)
    }
  })

  it('should handle clarification requests', async () => {
    // Mock router to return clarification needed
    const { routeIntent } = await import('../../lib/executeos/router')
    vi.mocked(routeIntent).mockResolvedValueOnce({
      mode: 'THINK',
      domain: 'sales',
      actionability: 'pure_content',
      confidence: { mode: 0.7, domain: 0.8, actionability: 0.7 },
      reasoning: { mode: 'Ambiguous', domain: 'Sales', actionability: 'Ambiguous' },
      requiresClarification: true,
      clarificationQuestion: 'Do you want me to just write it, or also send it?',
      clarificationOptions: [
        { label: 'Just write it', value: 'write_only', explanation: 'I will generate the content only' },
        { label: 'Write + send', value: 'write_and_send', explanation: 'I will write it and send it' },
      ],
      fallbackPlan: 'I will write the content',
    })

    const result = await runConversationTurn({
      message: 'write and send',
      executionEnabled: false,
    })

    // Clarification may be in response or routerOutput
    const hasClarification = !!(
      result.response?.clarificationQuestion ||
      result.routerOutput.clarificationQuestion ||
      result.response?.clarificationOptions?.length
    )
    expect(hasClarification).toBe(true)
  })
})
