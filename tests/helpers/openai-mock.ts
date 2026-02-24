/**
 * OpenAI Mock Helper
 * 
 * Provides consistent OpenAI client mocks for tests
 */

import { vi } from 'vitest'

export interface OpenAIMockResponse {
  id?: string
  object?: string
  created?: number
  model?: string
  choices: Array<{
    index?: number
    message: {
      role: string
      content: string
    }
    finish_reason?: string
  }>
  usage?: {
    prompt_tokens?: number
    completion_tokens?: number
    total_tokens?: number
  }
}

export function createOpenAIMock(defaultResponse?: OpenAIMockResponse) {
  const defaultMockResponse: OpenAIMockResponse = {
    id: 'mock-completion-id',
    object: 'chat.completion',
    created: Date.now(),
    model: 'gpt-4o-mini',
    choices: [{
      index: 0,
      message: {
        role: 'assistant',
        content: JSON.stringify({}),
      },
      finish_reason: 'stop',
    }],
    usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
    ...defaultResponse,
  }

  const mockCreate = vi.fn().mockResolvedValue(defaultMockResponse)

  return {
    chat: {
      completions: {
        create: mockCreate,
      },
    },
    mockCreate, // Expose for test customization
  }
}

/**
 * Create OpenAI mock with prompt-based responses
 */
export function createOpenAIMockWithResponses(
  responses: Map<string | RegExp, OpenAIMockResponse | (() => OpenAIMockResponse)>
) {
  const mockCreate = vi.fn().mockImplementation(async (params: any) => {
    const prompt = params.messages?.find((m: any) => m.role === 'user')?.content || ''
    
    for (const [pattern, response] of responses.entries()) {
      const matches = typeof pattern === 'string' 
        ? prompt.includes(pattern)
        : pattern.test(prompt)
      
      if (matches) {
        const result = typeof response === 'function' ? response() : response
        return result
      }
    }
    
    // Default response
    return {
      id: 'mock-completion-id',
      object: 'chat.completion',
      created: Date.now(),
      model: 'gpt-4o-mini',
      choices: [{
        index: 0,
        message: {
          role: 'assistant',
          content: JSON.stringify({}),
        },
        finish_reason: 'stop',
      }],
      usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
    }
  })

  return {
    chat: {
      completions: {
        create: mockCreate,
      },
    },
    mockCreate,
  }
}
