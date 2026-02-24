/**
 * Model Router + Cost Intelligence
 * 
 * PHASE 15 — MODEL ROUTER + COST INTELLIGENCE
 * 
 * Dynamic model routing:
 * - Select model by MODE (think/prepare/execute), DOMAIN, difficulty score, latency target, budget policy
 * - Per-user preferences: "Fast", "Balanced", "Max quality"
 * - Token/cost telemetry
 * - Budget caps + graceful downgrade
 */

import { IntelligenceMode } from './intelligence-modes'
import { RouterOutput } from './router'
import { getCostForModel, recordCostUsage, checkBudgetExceeded, getUserBudgetPolicy } from './cost-ledger'
import { isAnthropicAvailable } from '@/lib/anthropic'
import { isGoogleAIAvailable } from '@/lib/google-ai'
import { isLocalModelAvailable } from '@/lib/local-ai'
import { scoreDifficulty, type DifficultyScore } from './difficulty-scorer'
import { createClient } from '@/lib/supabase/server'

export type ModelPreference = 'fast' | 'balanced' | 'max_quality'
export type ModelTier = 'ultra_fast' | 'fast' | 'balanced' | 'high_quality' | 'max_quality'
export type ModelVendor = 'openai' | 'anthropic' | 'google' | 'local'

export interface ModelSelection {
  model: string
  vendor: ModelVendor
  tier: ModelTier
  reasoning: string
  estimatedCost: number // in cents
  latencyTarget: number // milliseconds
  fallbackModels?: string[] // Models to try if primary fails
}

export interface ModelRouterConfig {
  mode: IntelligenceMode
  domain: string
  difficultyScore: number // 0-1
  latencyTarget?: number // milliseconds
  budgetPolicy?: 'strict' | 'moderate' | 'unlimited'
  userPreference?: ModelPreference
  userId?: string
}

// Model definitions with cost and latency characteristics (exported for fallback lookup in model-executor)
export const MODEL_REGISTRY: Record<string, {
  vendor: ModelVendor
  tier: ModelTier
  costPer1kTokens: number // cents per 1k tokens
  avgLatency: number // milliseconds
  maxTokens: number
  capabilities: string[]
  available: () => boolean // Check if model is available
}> = {
  // OpenAI Models
  'gpt-4o-mini': {
    vendor: 'openai',
    tier: 'ultra_fast',
    costPer1kTokens: 0.15,
    avgLatency: 200,
    maxTokens: 128000,
    capabilities: ['text', 'reasoning', 'fast'],
    available: () => !!process.env.OPENAI_API_KEY,
  },
  'gpt-4o': {
    vendor: 'openai',
    tier: 'balanced',
    costPer1kTokens: 2.50,
    avgLatency: 500,
    maxTokens: 128000,
    capabilities: ['text', 'reasoning', 'multimodal', 'high_quality'],
    available: () => !!process.env.OPENAI_API_KEY,
  },
  'gpt-4-turbo': {
    vendor: 'openai',
    tier: 'high_quality',
    costPer1kTokens: 10.00,
    avgLatency: 1000,
    maxTokens: 128000,
    capabilities: ['text', 'reasoning', 'complex', 'max_quality'],
    available: () => !!process.env.OPENAI_API_KEY,
  },
  'gpt-4': {
    vendor: 'openai',
    tier: 'max_quality',
    costPer1kTokens: 30.00,
    avgLatency: 2000,
    maxTokens: 128000,
    capabilities: ['text', 'reasoning', 'complex', 'max_quality'],
    available: () => !!process.env.OPENAI_API_KEY,
  },
  // Anthropic Models
  'claude-3-haiku': {
    vendor: 'anthropic',
    tier: 'ultra_fast',
    costPer1kTokens: 0.25,
    avgLatency: 250,
    maxTokens: 200000,
    capabilities: ['text', 'reasoning', 'fast'],
    available: () => isAnthropicAvailable(),
  },
  'claude-3-sonnet': {
    vendor: 'anthropic',
    tier: 'balanced',
    costPer1kTokens: 3.00,
    avgLatency: 600,
    maxTokens: 200000,
    capabilities: ['text', 'reasoning', 'high_quality'],
    available: () => isAnthropicAvailable(),
  },
  'claude-3-opus': {
    vendor: 'anthropic',
    tier: 'max_quality',
    costPer1kTokens: 15.00,
    avgLatency: 1500,
    maxTokens: 200000,
    capabilities: ['text', 'reasoning', 'complex', 'max_quality'],
    available: () => isAnthropicAvailable(),
  },
  // Google Models
  'gemini-pro': {
    vendor: 'google',
    tier: 'balanced',
    costPer1kTokens: 0.50,
    avgLatency: 400,
    maxTokens: 32768,
    capabilities: ['text', 'reasoning', 'multimodal'],
    available: () => isGoogleAIAvailable(),
  },
  'gemini-ultra': {
    vendor: 'google',
    tier: 'high_quality',
    costPer1kTokens: 5.00,
    avgLatency: 800,
    maxTokens: 32768,
    capabilities: ['text', 'reasoning', 'multimodal', 'high_quality'],
    available: () => isGoogleAIAvailable(),
  },
  // Local Models (Ollama)
  'llama3': {
    vendor: 'local',
    tier: 'balanced',
    costPer1kTokens: 0, // Free (local)
    avgLatency: 1000,
    maxTokens: 8192,
    capabilities: ['text', 'reasoning'],
    available: () => isLocalModelAvailable(),
  },
  'mistral': {
    vendor: 'local',
    tier: 'balanced',
    costPer1kTokens: 0,
    avgLatency: 800,
    maxTokens: 8192,
    capabilities: ['text', 'reasoning'],
    available: () => isLocalModelAvailable(),
  },
}

/**
 * Select optimal model based on configuration with multi-vendor support
 */
export async function selectModel(
  config: ModelRouterConfig
): Promise<ModelSelection> {
  const {
    mode,
    domain,
    difficultyScore,
    latencyTarget,
    budgetPolicy = 'moderate',
    userPreference = 'balanced',
    userId,
  } = config

  // Check budget constraints
  if (userId) {
    const budgetExceeded = await checkBudgetExceeded(userId, budgetPolicy)
    if (budgetExceeded.exceeded) {
      // Force downgrade to cheapest available model
      const cheapest = findCheapestAvailableModel()
      return {
        model: cheapest.model,
        vendor: cheapest.vendor,
        tier: cheapest.tier,
        reasoning: `Budget exceeded. Downgraded to cheapest model: ${cheapest.model}`,
        estimatedCost: cheapest.cost,
        latencyTarget: cheapest.latency,
      }
    }
  }

  // Determine required tier based on mode, difficulty, and preference
  let requiredTier: ModelTier = 'balanced'

  // Mode-based selection
  if (mode === 'THINK') {
    if (userPreference === 'fast') {
      requiredTier = 'ultra_fast'
    } else if (userPreference === 'max_quality') {
      requiredTier = 'max_quality'
    } else {
      requiredTier = 'balanced'
    }
  } else if (mode === 'PREPARE') {
    // Planning can use balanced model
    requiredTier = difficultyScore > 0.7 ? 'high_quality' : 'balanced'
  } else if (mode === 'EXECUTE') {
    // Execution needs reliability, use balanced or high quality
    requiredTier = difficultyScore > 0.8 ? 'high_quality' : 'balanced'
  }

  // Adjust for difficulty
  if (difficultyScore > 0.8) {
    if (requiredTier === 'ultra_fast') requiredTier = 'fast'
    if (requiredTier === 'fast') requiredTier = 'balanced'
    if (requiredTier === 'balanced') requiredTier = 'high_quality'
  }

  // Adjust for latency target
  if (latencyTarget && latencyTarget < 500) {
    // Need fast response, prefer faster models
    if (requiredTier === 'max_quality') requiredTier = 'high_quality'
    if (requiredTier === 'high_quality') requiredTier = 'balanced'
  }

  // Select model with vendor preference and fallback
  const selection = selectModelWithVendorPreference(requiredTier, userPreference, budgetPolicy)
  
  // Generate fallback models
  const fallbackModels = generateFallbackModels(selection.model, requiredTier)

  const modelInfo = MODEL_REGISTRY[selection.model]
  const estimatedCost = modelInfo.costPer1kTokens

  return {
    model: selection.model,
    vendor: selection.vendor,
    tier: selection.tier,
    reasoning: `Selected ${selection.model} (${selection.vendor}, ${selection.tier}) for ${mode} mode, difficulty ${difficultyScore.toFixed(2)}, preference ${userPreference}`,
    estimatedCost,
    latencyTarget: modelInfo.avgLatency,
    fallbackModels,
  }
}

/**
 * Select model with vendor preference
 */
function selectModelWithVendorPreference(
  requiredTier: ModelTier,
  userPreference: ModelPreference,
  budgetPolicy: 'strict' | 'moderate' | 'unlimited'
): { model: string; vendor: ModelVendor; tier: ModelTier } {
  // Vendor preference order based on user preference
  const vendorOrder: ModelVendor[] = 
    userPreference === 'fast' 
      ? ['openai', 'anthropic', 'google', 'local'] // OpenAI fastest
      : userPreference === 'max_quality'
      ? ['anthropic', 'openai', 'google', 'local'] // Anthropic best quality
      : ['openai', 'anthropic', 'google', 'local'] // Balanced: OpenAI default

  // Find available models in required tier
  const availableModels = Object.entries(MODEL_REGISTRY)
    .filter(([_, info]) => info.tier === requiredTier && info.available())
    .map(([name, info]) => ({ name, vendor: info.vendor, tier: info.tier }))

  // Try vendors in preference order
  for (const vendor of vendorOrder) {
    const modelInfo = availableModels.find(m => m.vendor === vendor)
    if (modelInfo) {
      // Return minimal ModelSelection (caller will add reasoning/cost)
      return {
        model: modelInfo.name || 'unknown',
        vendor: modelInfo.vendor,
        tier: modelInfo.tier,
      } as ModelSelection
    }
  }

  // If no exact tier match, find closest available
  const tierOrder: ModelTier[] = ['ultra_fast', 'fast', 'balanced', 'high_quality', 'max_quality']
  const requiredIndex = tierOrder.indexOf(requiredTier)

  for (const vendor of vendorOrder) {
    for (const [name, info] of Object.entries(MODEL_REGISTRY)) {
      if (info.vendor === vendor && info.available()) {
        const modelIndex = tierOrder.indexOf(info.tier)
        if (modelIndex >= requiredIndex) {
          return { model: name, vendor: info.vendor, tier: info.tier }
        }
      }
    }
  }

  // Fallback to cheapest available
  const cheapest = findCheapestAvailableModel()
  return { model: cheapest.model, vendor: cheapest.vendor, tier: cheapest.tier }
}

/**
 * Generate fallback models for automatic retry
 */
function generateFallbackModels(primaryModel: string, requiredTier: ModelTier): string[] {
  const primaryInfo = MODEL_REGISTRY[primaryModel]
  if (!primaryInfo) return []

  const fallbacks: string[] = []
  const tierOrder: ModelTier[] = ['ultra_fast', 'fast', 'balanced', 'high_quality', 'max_quality']
  const requiredIndex = tierOrder.indexOf(requiredTier)

  // Add models from same or higher tier, different vendor
  for (const [name, info] of Object.entries(MODEL_REGISTRY)) {
    if (name === primaryModel) continue
    if (!info.available()) continue
    if (info.vendor === primaryInfo.vendor) continue // Prefer different vendor

    const modelIndex = tierOrder.indexOf(info.tier)
    if (modelIndex >= requiredIndex) {
      fallbacks.push(name)
    }
  }

  return fallbacks.slice(0, 3) // Max 3 fallbacks
}

/**
 * Find cheapest available model
 */
function findCheapestAvailableModel(): {
  model: string
  vendor: ModelVendor
  tier: ModelTier
  cost: number
  latency: number
} {
  let cheapest: { model: string; vendor: ModelVendor; tier: ModelTier; cost: number; latency: number } | null = null

  for (const [name, info] of Object.entries(MODEL_REGISTRY)) {
    if (!info.available()) continue

    if (!cheapest || info.costPer1kTokens < cheapest.cost) {
      cheapest = {
        model: name,
        vendor: info.vendor,
        tier: info.tier,
        cost: info.costPer1kTokens,
        latency: info.avgLatency,
      }
    }
  }

  // Fallback to gpt-4o-mini if nothing available
  return cheapest || {
    model: 'gpt-4o-mini',
    vendor: 'openai',
    tier: 'ultra_fast',
    cost: 0.15,
    latency: 200,
  }
}

/**
 * Get user model preference
 */
export async function getUserModelPreference(userId: string): Promise<ModelPreference> {
  const supabase = await createClient()

  try {
    const { data: prefs } = await supabase
      .from('user_preferences')
      .select('model_preference')
      .eq('user_id', userId)
      .single()

    return (prefs?.model_preference as ModelPreference) || 'balanced'
  } catch (error) {
    return 'balanced' // Default
  }
}

/**
 * Set user model preference
 */
export async function setUserModelPreference(
  userId: string,
  preference: ModelPreference
): Promise<void> {
  const supabase = await createClient()

  try {
    await supabase
      .from('user_preferences')
      .upsert({
        user_id: userId,
        model_preference: preference,
        updated_at: new Date().toISOString(),
      }, {
        onConflict: 'user_id',
      })
  } catch (error) {
    console.warn('Failed to set user model preference:', error)
  }
}

/**
 * Calculate difficulty score for a task (uses difficulty-scorer)
 */
export async function calculateDifficultyScore(
  task: string,
  domain: string,
  routerOutput?: RouterOutput
): Promise<number> {
  const difficultyResult = await scoreDifficulty(
    task,
    (routerOutput || ({
      mode: 'THINK' as const,
      domain,
      confidence: { mode: 0.8, domain: 0.8, actionability: 0.5 },
      actionability: 'pure_content' as const,
      reasoning: { mode: '', domain: '', actionability: '' },
      requiresClarification: false,
    } as RouterOutput)) as any // Cast to any to handle universal-router type mismatch
  )

  return difficultyResult.score
}

/**
 * Record model usage for cost tracking
 */
export async function recordModelUsage(
  userId: string,
  model: string,
  inputTokens: number,
  outputTokens: number,
  runId?: string
): Promise<void> {
  const modelInfo = MODEL_REGISTRY[model]
  if (!modelInfo) {
    console.warn(`Unknown model: ${model}`)
    return
  }

  const inputCost = (inputTokens / 1000) * modelInfo.costPer1kTokens
  const outputCost = (outputTokens / 1000) * (modelInfo.costPer1kTokens * 2) // Output typically 2x input cost
  const totalCost = inputCost + outputCost

  await recordCostUsage(userId, {
    model,
    inputTokens,
    outputTokens,
    cost: totalCost,
    runId,
  })
}

/**
 * Get model for LLM call based on context
 */
export async function getModelForCall(
  mode: IntelligenceMode,
  domain: string,
  task: string,
  routerOutput?: RouterOutput,
  userId?: string
): Promise<string> {
  const userPreference = userId ? await getUserModelPreference(userId) : 'balanced'
  const difficultyScore = await calculateDifficultyScore(task, domain, routerOutput)
  const budgetPolicy = userId ? await getUserBudgetPolicy(userId) : 'moderate'

  const selection = await selectModel({
    mode,
    domain,
    difficultyScore,
    budgetPolicy,
    userPreference,
    userId,
  })

  return selection.model
}
