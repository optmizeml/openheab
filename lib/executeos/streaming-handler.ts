/**
 * Streaming Handler
 * 
 * PHASE 4: Perceived Speed
 * 
 * Handles streaming responses for THINK/PREPARE modes
 */

import { getOpenAIClient } from '@/lib/openai'
import type { RouterOutput } from './router'

export interface StreamingOptions {
  message: string
  routerOutput: RouterOutput
  userId?: string
  onChunk?: (chunk: string) => void
  onComplete?: (content: string) => void
  onError?: (error: Error) => void
}

/**
 * Stream THINK mode content generation
 */
export async function streamThinkContent(
  options: StreamingOptions
): Promise<string> {
  const { message, routerOutput, userId, onChunk, onComplete, onError } = options
  
  try {
    const openai = getOpenAIClient()
    
    // Retrieve safe memory for domain (if userId provided)
    let memoryContext = ''
    if (userId) {
      try {
        const { retrieveSafeMemory, applyMemoryToPlanning } = await import('./memory-policy')
        const memory = await retrieveSafeMemory({
          domain: routerOutput.domain,
          mode: 'THINK',
          intentText: message,
          userId,
        })
        const applied = applyMemoryToPlanning(memory, routerOutput, message)
        if (applied.suggestions.length > 0) {
          memoryContext = `\n\nUser preferences:\n${applied.suggestions.map(s => `- ${s}`).join('\n')}`
        }
      } catch (error) {
        console.warn('Memory retrieval failed:', error)
      }
    }
    
    const systemPrompt = `You are a helpful assistant that generates content. The user wants content generation only - NO execution, NO planning, NO actions, NO steps.

Domain: ${routerOutput.domain}
Actionability: ${routerOutput.actionability}${memoryContext}

Generate the requested content directly. Be helpful, clear, and concise. Do NOT break it down into steps. Just provide the content.`

    let fullContent = ''
    
    const stream = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: message },
      ],
      temperature: 0.7,
      stream: true,
    })

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content || ''
      if (content) {
        fullContent += content
        onChunk?.(content)
      }
    }

    onComplete?.(fullContent)
    return fullContent
  } catch (error: any) {
    onError?.(error)
    throw error
  }
}
