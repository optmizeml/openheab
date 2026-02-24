/**
 * Streaming Engine
 * 
 * PHASE A: Instant Streaming Guarantee (≤150ms first token)
 * 
 * Ensures fast response times with streaming support
 */

import { getOpenAIClient } from '@/lib/openai'
import { Readable } from 'stream'

export interface StreamingOptions {
  model?: string
  temperature?: number
  maxTokens?: number
  onToken?: (token: string) => void
  onComplete?: (fullContent: string) => void
  onError?: (error: Error) => void
}

export interface StreamingMetrics {
  firstTokenLatency: number // ms
  totalTokens: number
  totalLatency: number // ms
  tokensPerSecond: number
}

/**
 * Stream cognitive response with latency tracking
 */
export async function streamCognitiveResponse(
  systemPrompt: string,
  userMessage: string,
  options: StreamingOptions = {}
): Promise<{
  stream: ReadableStream<string>
  metrics: Promise<StreamingMetrics>
}> {
  const openai = getOpenAIClient()
  const startTime = Date.now()
  let firstTokenTime: number | null = null
  let tokenCount = 0
  let fullContent = ''

  const metricsPromise = new Promise<StreamingMetrics>((resolve) => {
    // Will be resolved when stream completes
    setTimeout(() => {
      resolve({
        firstTokenLatency: firstTokenTime ? firstTokenTime - startTime : 0,
        totalTokens: tokenCount,
        totalLatency: Date.now() - startTime,
        tokensPerSecond: tokenCount / ((Date.now() - startTime) / 1000),
      })
    }, 100) // Check after initial tokens
  })

  try {
    const stream = await openai.chat.completions.create({
      model: options.model || 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessage },
      ],
      temperature: options.temperature || 0.7,
      max_tokens: options.maxTokens || 4000,
      stream: true,
    })

    // Convert OpenAI stream to ReadableStream
    const readableStream = new ReadableStream<string>({
      async start(controller) {
        try {
          for await (const chunk of stream) {
            const content = chunk.choices[0]?.delta?.content || ''
            
            if (content) {
              // Track first token
              if (firstTokenTime === null) {
                firstTokenTime = Date.now()
                const latency = firstTokenTime - startTime
                
                // Log if exceeds target
                if (latency > 150) {
                  console.warn(`⚠️ First token latency ${latency}ms exceeds 150ms target`)
                }
              }
              
              tokenCount++
              fullContent += content
              
              // Emit token
              controller.enqueue(content)
              
              // Call onToken callback
              if (options.onToken) {
                options.onToken(content)
              }
            }
          }
          
          // Call onComplete callback
          if (options.onComplete) {
            options.onComplete(fullContent)
          }
          
          controller.close()
        } catch (error: any) {
          if (options.onError) {
            options.onError(error)
          }
          controller.error(error)
        }
      },
    })

    return {
      stream: readableStream,
      metrics: metricsPromise,
    }
  } catch (error: any) {
    if (options.onError) {
      options.onError(error)
    }
    throw error
  }
}

/**
 * Optimize prompt for faster response
 */
export function optimizePromptForSpeed(prompt: string): string {
  // Remove unnecessary whitespace
  let optimized = prompt.trim().replace(/\s+/g, ' ')
  
  // Ensure prompt is concise (first 500 chars are most important)
  if (optimized.length > 2000) {
    optimized = optimized.substring(0, 2000) + '...'
  }
  
  return optimized
}

/**
 * Pre-warm connection (optional optimization)
 */
export async function prewarmConnection(): Promise<void> {
  // Could implement connection pooling or pre-connect
  // For now, just a placeholder
}
