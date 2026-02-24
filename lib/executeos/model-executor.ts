/**
 * Model Executor
 * 
 * PHASE A1 — MULTI-MODEL ORCHESTRATION
 * 
 * Executes LLM calls across multiple vendors with automatic fallback
 */

import { getOpenAIClient } from '@/lib/openai'
import { getAnthropicClient } from '@/lib/anthropic'
import { getGoogleAIClient } from '@/lib/google-ai'
import { callLocalModel } from '@/lib/local-ai'
import { ModelSelection, ModelVendor, recordModelUsage, MODEL_REGISTRY } from './model-router'

export interface ModelCallOptions {
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>
  temperature?: number
  maxTokens?: number
  userId?: string
  runId?: string
}

export interface ModelCallResult {
  content: string
  model: string
  vendor: ModelVendor
  usage: {
    promptTokens: number
    completionTokens: number
    totalTokens: number
  }
  latency: number
}

/**
 * Execute LLM call with automatic fallback
 */
export async function executeModelCall(
  selection: ModelSelection,
  options: ModelCallOptions
): Promise<ModelCallResult> {
  const startTime = Date.now()
  let lastError: Error | null = null

  // Try primary model
  try {
    const result = await callModel(selection.model, selection.vendor, options)
    const latency = Date.now() - startTime

    // Record usage
    if (options.userId) {
      await recordModelUsage(
        options.userId,
        selection.model,
        result.usage.promptTokens,
        result.usage.completionTokens,
        options.runId
      )
    }

    return {
      ...result,
      model: selection.model,
      vendor: selection.vendor,
      latency,
    }
  } catch (error) {
    lastError = error as Error
    console.warn(`Primary model ${selection.model} failed:`, error)
  }

  // Try fallback models
  if (selection.fallbackModels && selection.fallbackModels.length > 0) {
    for (const fallbackModel of selection.fallbackModels) {
      try {
        const fallbackInfo = Object.entries(MODEL_REGISTRY)
          .find(([name]) => name === fallbackModel)?.[1] as (typeof MODEL_REGISTRY)[string]

        if (!fallbackInfo || !fallbackInfo.available()) {
          continue
        }

        const result = await callModel(fallbackModel, fallbackInfo.vendor, options)
        const latency = Date.now() - startTime

        // Record usage
        if (options.userId) {
          await recordModelUsage(
            options.userId,
            fallbackModel,
            result.usage.promptTokens,
            result.usage.completionTokens,
            options.runId
          )
        }

        console.warn(`Fallback to ${fallbackModel} succeeded after ${selection.model} failed`)

        return {
          ...result,
          model: fallbackModel,
          vendor: (fallbackInfo as any).vendor,
          latency,
        }
      } catch (error) {
        console.warn(`Fallback model ${fallbackModel} also failed:`, error)
        lastError = error as Error
      }
    }
  }

  // All models failed
  throw new Error(`All models failed. Last error: ${lastError?.message}`)
}

/**
 * Call specific model by vendor
 */
async function callModel(
  model: string,
  vendor: ModelVendor,
  options: ModelCallOptions
): Promise<{ content: string; usage: { promptTokens: number; completionTokens: number; totalTokens: number } }> {
  switch (vendor) {
    case 'openai':
      return await callOpenAI(model, options)
    case 'anthropic':
      return await callAnthropic(model, options)
    case 'google':
      return await callGoogle(model, options)
    case 'local':
      return await callLocal(model, options)
    default:
      throw new Error(`Unknown vendor: ${vendor}`)
  }
}

/**
 * Call OpenAI model
 */
async function callOpenAI(
  model: string,
  options: ModelCallOptions
): Promise<{ content: string; usage: { promptTokens: number; completionTokens: number; totalTokens: number } }> {
  const openai = getOpenAIClient()

  const response = await openai.chat.completions.create({
    model,
    messages: options.messages,
    temperature: options.temperature || 0.7,
    max_tokens: options.maxTokens,
  })

  return {
    content: response.choices[0]?.message?.content || '',
    usage: {
      promptTokens: response.usage?.prompt_tokens || 0,
      completionTokens: response.usage?.completion_tokens || 0,
      totalTokens: response.usage?.total_tokens || 0,
    },
  }
}

/**
 * Call Anthropic model
 */
async function callAnthropic(
  model: string,
  options: ModelCallOptions
): Promise<{ content: string; usage: { promptTokens: number; completionTokens: number; totalTokens: number } }> {
  const anthropic = await getAnthropicClient()

  // Convert messages format (Anthropic uses different format)
  const systemMessage = options.messages.find(m => m.role === 'system')?.content || ''
  const userMessages = options.messages
    .filter(m => m.role !== 'system')
    .map(m => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content,
    }))

  const response = await anthropic.messages.create({
    model,
    max_tokens: options.maxTokens || 4096,
    temperature: options.temperature || 0.7,
    system: systemMessage,
    messages: userMessages as any,
  })

  const content = response.content
    .filter((block: any) => block.type === 'text')
    .map((block: any) => block.text)
    .join('')

  return {
    content,
    usage: {
      promptTokens: response.usage.input_tokens || 0,
      completionTokens: response.usage.output_tokens || 0,
      totalTokens: (response.usage.input_tokens || 0) + (response.usage.output_tokens || 0),
    },
  }
}

/**
 * Call Google AI model
 */
async function callGoogle(
  model: string,
  options: ModelCallOptions
): Promise<{ content: string; usage: { promptTokens: number; completionTokens: number; totalTokens: number } }> {
  const google = getGoogleAIClient()
  const genModel = google.getGenerativeModel({ model })

  // Convert messages format
  const systemMessage = options.messages.find(m => m.role === 'system')?.content || ''
  const userMessages = options.messages
    .filter(m => m.role !== 'system')
    .map(m => m.content)

  const prompt = systemMessage 
    ? `${systemMessage}\n\n${userMessages.join('\n\n')}`
    : userMessages.join('\n\n')

  const result = await genModel.generateContent({
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: options.temperature || 0.7,
      maxOutputTokens: options.maxTokens,
    },
  })

  const response = result.response
  const content = response.text()

  // Google doesn't always provide token usage in the same way
  // Estimate based on content length
  const estimatedPromptTokens = Math.ceil(prompt.length / 4)
  const estimatedCompletionTokens = Math.ceil(content.length / 4)

  return {
    content,
    usage: {
      promptTokens: estimatedPromptTokens,
      completionTokens: estimatedCompletionTokens,
      totalTokens: estimatedPromptTokens + estimatedCompletionTokens,
    },
  }
}

/**
 * Call local model
 */
async function callLocal(
  model: string,
  options: ModelCallOptions
): Promise<{ content: string; usage: { promptTokens: number; completionTokens: number; totalTokens: number } }> {
  const result = await callLocalModel(options.messages, {
    temperature: options.temperature,
    maxTokens: options.maxTokens,
  })

  return {
    content: result.content,
    usage: {
      promptTokens: result.usage?.promptTokens || 0,
      completionTokens: result.usage?.completionTokens || 0,
      totalTokens: (result.usage?.promptTokens || 0) + (result.usage?.completionTokens || 0),
    },
  }
}
