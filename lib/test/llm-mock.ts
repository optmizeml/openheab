/**
 * LLM Mock Infrastructure
 * 
 * Provides deterministic mocks for OpenAI, router, planner, and clarifier.
 * All tests should use these mocks to avoid hitting real APIs.
 */

import { vi } from 'vitest'
import type { RouterOutputCanonical, ExecutionPlanCanonical, Mode } from '@/lib/executeos/types/canonical'

/**
 * Mock OpenAI client responses
 */
export function createOpenAIMock() {
  const mockClient = {
    chat: {
      completions: {
        create: vi.fn(),
      },
    },
    audio: {
      transcriptions: {
        create: vi.fn(),
      },
    },
  }

  return mockClient
}

/**
 * Default router output fixture (THINK mode)
 */
export function makeRouterOutputTHINK(overrides?: Partial<RouterOutputCanonical>): RouterOutputCanonical {
  return {
    mode: 'THINK' as Mode,
    domain: 'content',
    confidence: {
      score: 0.9,
      reasons: ['User is asking for information/planning'],
    },
    reasoning: {
      short: 'This is a content/planning request',
      bullets: ['No execution required', 'Information gathering'],
    },
    needsClarification: false,
    execution: {
      allowed: false,
    },
    ...overrides,
  }
}

/**
 * Default router output fixture (PREPARE mode)
 */
export function makeRouterOutputPREPARE(overrides?: Partial<RouterOutputCanonical>): RouterOutputCanonical {
  return {
    mode: 'PREPARE' as Mode,
    domain: 'sales',
    confidence: {
      score: 0.85,
      reasons: ['User wants a plan for execution'],
    },
    reasoning: {
      short: 'This requires a plan before execution',
      bullets: ['Plan generation needed', 'No immediate execution'],
    },
    needsClarification: false,
    execution: {
      allowed: false,
    },
    ...overrides,
  }
}

/**
 * Default router output fixture (EXECUTE mode)
 */
export function makeRouterOutputEXECUTE(overrides?: Partial<RouterOutputCanonical>): RouterOutputCanonical {
  return {
    mode: 'EXECUTE' as Mode,
    domain: 'sales',
    confidence: {
      score: 0.95,
      reasons: ['User explicitly requests execution'],
    },
    reasoning: {
      short: 'This is an execution request',
      bullets: ['Execution required', 'Clear intent'],
    },
    needsClarification: false,
    execution: {
      allowed: true,
    },
    ...overrides,
  }
}

/**
 * Default execution plan fixture
 */
export function makeExecutionPlan(overrides?: Partial<ExecutionPlanCanonical>): ExecutionPlanCanonical {
  return {
    steps: [
      {
        id: 'step-1',
        title: 'Analyze requirements',
        kind: 'cognitive',
        risk: 'low',
        requiresApproval: false,
        description: 'Analyze requirements',
        dependencies: [],
      },
      {
        id: 'step-2',
        title: 'Execute action',
        kind: 'external_action',
        risk: 'low',
        requiresApproval: false,
        description: 'Execute action',
        dependencies: ['step-1'],
      },
    ],
    estimatedTotalDuration: 60,
    requiredIntegrations: [],
    canExecuteFully: false,
    simulationCount: 0,
    ...overrides,
  }
}

/**
 * Setup OpenAI mock to return router output
 */
export function mockRouterCall(
  mockOpenAI: any,
  routerOutput: RouterOutputCanonical
) {
  mockOpenAI.chat.completions.create.mockResolvedValueOnce({
    id: 'mock-completion-id',
    object: 'chat.completion',
    created: Date.now(),
    model: 'gpt-4',
    choices: [
      {
        index: 0,
        message: {
          role: 'assistant',
          content: JSON.stringify(routerOutput),
        },
        finish_reason: 'stop',
      },
    ],
    usage: {
      prompt_tokens: 100,
      completion_tokens: 50,
      total_tokens: 150,
    },
  })
}

/**
 * Setup OpenAI mock to return execution plan
 */
export function mockPlannerCall(
  mockOpenAI: any,
  executionPlan: ExecutionPlanCanonical
) {
  mockOpenAI.chat.completions.create.mockResolvedValueOnce({
    id: 'mock-completion-id',
    object: 'chat.completion',
    created: Date.now(),
    model: 'gpt-4',
    choices: [
      {
        index: 0,
        message: {
          role: 'assistant',
          content: JSON.stringify(executionPlan),
        },
        finish_reason: 'stop',
      },
    ],
    usage: {
      prompt_tokens: 200,
      completion_tokens: 300,
      total_tokens: 500,
    },
  })
}

/**
 * Setup OpenAI mock to return clarification request
 */
export function mockClarifierCall(
  mockOpenAI: any,
  clarification: {
    question: string
    options?: string[]
  }
) {
  mockOpenAI.chat.completions.create.mockResolvedValueOnce({
    id: 'mock-completion-id',
    object: 'chat.completion',
    created: Date.now(),
    model: 'gpt-4',
    choices: [
      {
        index: 0,
        message: {
          role: 'assistant',
          content: JSON.stringify(clarification),
        },
        finish_reason: 'stop',
      },
    ],
    usage: {
      prompt_tokens: 150,
      completion_tokens: 75,
      total_tokens: 225,
    },
  })
}

/**
 * Setup OpenAI mock to return text response (for THINK mode)
 */
export function mockThinkCall(
  mockOpenAI: any,
  response: string
) {
  mockOpenAI.chat.completions.create.mockResolvedValueOnce({
    id: 'mock-completion-id',
    object: 'chat.completion',
    created: Date.now(),
    model: 'gpt-4',
    choices: [
      {
        index: 0,
        message: {
          role: 'assistant',
          content: response,
        },
        finish_reason: 'stop',
      },
    ],
    usage: {
      prompt_tokens: 100,
      completion_tokens: 200,
      total_tokens: 300,
    },
  })
}

/**
 * Setup OpenAI mock to return transcription
 */
export function mockTranscriptionCall(
  mockOpenAI: any,
  transcript: string
) {
  mockOpenAI.audio.transcriptions.create.mockResolvedValueOnce({
    text: transcript,
    duration: 30,
    language: 'en',
    segments: [],
  })
}

/**
 * Mock the router module
 */
export function createRouterMock() {
  return {
    routeIntent: vi.fn(),
  }
}

/**
 * Mock the planner module
 */
export function createPlannerMock() {
  return {
    generatePlan: vi.fn(),
  }
}

/**
 * Mock the clarifier module
 */
export function createClarifierMock() {
  return {
    requestClarification: vi.fn(),
  }
}
