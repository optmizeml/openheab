/**
 * Anthropic Claude Client
 * 
 * PHASE A1 — MULTI-MODEL ORCHESTRATION
 * 
 * Optional Anthropic support - only available if package is installed
 * Uses dynamic import to avoid build-time errors
 */

// Lazy load - only import when actually needed
let Anthropic: any = null
let anthropicLoadPromise: Promise<any> | null = null

async function loadAnthropic(): Promise<any> {
  if (Anthropic) return Anthropic
  if (anthropicLoadPromise) return anthropicLoadPromise
  
  anthropicLoadPromise = (async () => {
    try {
      // Only try to load if API key is set
      if (!process.env.ANTHROPIC_API_KEY) {
        return null
      }
      
      // Dynamic import - this will fail at runtime if package not installed
      // but won't break the build
      const anthropicModule = await import('@anthropic-ai/sdk')
      Anthropic = anthropicModule.default || anthropicModule
      return Anthropic
    } catch (error) {
      // Package not installed or import failed
      console.warn('Anthropic SDK not available:', error instanceof Error ? error.message : 'Unknown error')
      return null
    }
  })()
  
  return anthropicLoadPromise
}

let anthropicClient: any = null

export async function getAnthropicClient(): Promise<any> {
  const AnthropicModule = await loadAnthropic()
  if (!AnthropicModule) {
    throw new Error('@anthropic-ai/sdk package is not installed or ANTHROPIC_API_KEY is not set. Install it with: npm install @anthropic-ai/sdk')
  }
  
  if (anthropicClient) {
    return anthropicClient
  }

  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY environment variable is required')
  }

  anthropicClient = new AnthropicModule({
    apiKey,
  })

  return anthropicClient
}

// Synchronous check - only checks env var, not actual package availability
// For actual availability check, use getAnthropicClient() and catch errors
export function isAnthropicAvailable(): boolean {
  return !!process.env.ANTHROPIC_API_KEY
}
