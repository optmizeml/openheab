/**
 * Local AI Models (Ollama, etc.)
 * 
 * PHASE A1 — MULTI-MODEL ORCHESTRATION
 */

export interface LocalModelConfig {
  baseUrl: string
  model: string
  apiKey?: string
}

let localModelConfig: LocalModelConfig | null = null

export function configureLocalModel(config: LocalModelConfig): void {
  localModelConfig = config
}

export function getLocalModelConfig(): LocalModelConfig | null {
  return localModelConfig
}

export function isLocalModelAvailable(): boolean {
  return !!localModelConfig
}

/**
 * Call local model via Ollama-compatible API
 */
export async function callLocalModel(
  messages: Array<{ role: string; content: string }>,
  options?: {
    temperature?: number
    maxTokens?: number
  }
): Promise<{ content: string; usage?: { promptTokens: number; completionTokens: number } }> {
  if (!localModelConfig) {
    throw new Error('Local model not configured')
  }

  const response = await fetch(`${localModelConfig.baseUrl}/api/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(localModelConfig.apiKey && { Authorization: `Bearer ${localModelConfig.apiKey}` }),
    },
    body: JSON.stringify({
      model: localModelConfig.model,
      messages: messages.map(m => ({
        role: m.role === 'system' ? 'system' : m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content,
      })),
      options: {
        temperature: options?.temperature || 0.7,
        num_predict: options?.maxTokens || 2048,
      },
    }),
  })

  if (!response.ok) {
    throw new Error(`Local model API error: ${response.statusText}`)
  }

  const data = await response.json()

  return {
    content: data.message?.content || '',
    usage: {
      promptTokens: data.prompt_eval_count || 0,
      completionTokens: data.eval_count || 0,
    },
  }
}
