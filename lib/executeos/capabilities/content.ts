/**
 * Content Generation Capabilities
 * Basic AI content generation
 */

import { z } from 'zod'
import { defineCapability, CapabilityExecutionContext, ActionPreview, CanExecuteResult, AuditEntry } from '../capability-registry'

// Content Generate
export const contentGenerate = defineCapability({
  id: 'content.generate',
  description: 'Generate text content using AI',
  inputSchema: z.object({
    prompt: z.string(),
    type: z.string().optional(),
  }),
  outputSchema: z.object({
    content: z.string(),
  }),
  riskLevel: 'low',
  
  async canExecute() {
    return { allowed: true } // Always available (uses OpenAI)
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Generate ${input.type || 'content'}`,
      description: `Prompt: ${input.prompt.substring(0, 100)}${input.prompt.length > 100 ? '...' : ''}`,
      riskLevel: 'low',
      actionType: 'content',
    }
  },

  async execute(context, input) {
    const { getOpenAIClient } = await import('@/lib/openai')
    const openai = getOpenAIClient()

    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: `You are a content generator. Generate ${input.type || 'content'} based on the user's request.`,
        },
        {
          role: 'user',
          content: input.prompt,
        },
      ],
      temperature: 0.7,
    })

    return {
      content: response.choices[0]?.message?.content || '',
    }
  },

  idempotencyKey(context, input) {
    return `content_generate_${input.prompt.substring(0, 50)}_${input.type || 'default'}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'content.generate',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        type: input.type,
        promptLength: input.prompt.length,
      },
      result: output ? {
        contentLength: output.content?.length || 0,
      } : undefined,
      error,
      riskLevel: 'low',
    }
  },
})

// Data Parse
export const dataParse = defineCapability({
  id: 'data.parse',
  description: 'Parse structured data (CSV, text, JSON)',
  inputSchema: z.object({
    data: z.string(),
    format: z.enum(['csv', 'text', 'json']),
  }),
  outputSchema: z.object({
    parsed: z.array(z.record(z.any())),
  }),
  riskLevel: 'low',
  
  async canExecute() {
    return { allowed: true } // Always available (pure function)
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Parse ${input.format} data`,
      description: `Data length: ${input.data.length} characters`,
      riskLevel: 'low',
      actionType: 'data',
    }
  },

  async execute(context, input) {
    if (input.format === 'csv' || input.format === 'text') {
      const lines = input.data.split('\n').filter(l => l.trim())
      const parsed = lines.map(line => {
        const parts = line.split(',').map(p => p.trim())
        return {
          email: parts[0] || '',
          name: parts[1] || undefined,
          company: parts[2] || undefined,
        }
      })
      return { parsed }
    } else if (input.format === 'json') {
      const parsed = JSON.parse(input.data)
      return { parsed: Array.isArray(parsed) ? parsed : [parsed] }
    }
    
    throw new Error(`Format ${input.format} not yet supported`)
  },

  idempotencyKey(context, input) {
    return `data_parse_${input.format}_${input.data.substring(0, 50)}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'data.parse',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        format: input.format,
        dataLength: input.data.length,
      },
      result: output ? {
        parsedCount: output.parsed?.length || 0,
      } : undefined,
      error,
      riskLevel: 'low',
    }
  },
})
