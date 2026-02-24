/**
 * Caching & Deduping
 * 
 * PHASE 3: Stop Recomputing
 * 
 * Caching with stable keys:
 * - Router cache: hash(normalized_message + user_context_version), ttl=10min
 * - Clarifier cache: hash(message + router_output), ttl=10min
 * - Planner cache (PREPARE only): hash(message + mode + domain + memory_digest), ttl=30min
 * - Conversation turn dedupe: same user + same message within 30s = reuse prior response
 */

import { createHash } from 'crypto'
import { createClient } from '@/lib/supabase/server'
import type { RouterOutput } from './router'
import type { ExecutionPlanCanonical } from './types/canonical'

export interface CacheEntry<T> {
  key: string
  value: T
  expiresAt: number
  createdAt: number
}

// In-memory cache (fallback if no DB)
const memoryCache = new Map<string, CacheEntry<any>>()

/**
 * Generate cache key from normalized message and context
 */
export function generateCacheKey(
  prefix: string,
  message: string,
  context?: Record<string, any>
): string {
  // Normalize message (lowercase, trim, remove extra spaces)
  const normalized = message
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
  
  // Create hash of normalized message + context
  const contextStr = context ? JSON.stringify(context) : ''
  const hashInput = `${normalized}${contextStr}`
  const hash = createHash('sha256').update(hashInput).digest('hex')
  
  return `${prefix}:${hash.substring(0, 16)}`
}

/**
 * Get cached value
 */
export async function getCached<T>(
  key: string,
  ttlSeconds: number = 600
): Promise<T | null> {
  try {
    // Try Supabase cache table first
    const supabase = await createClient()
    const { data, error } = await supabase
      .from('cache_entries')
      .select('value, expires_at')
      .eq('key', key)
      .single()
    
    if (!error && data) {
      const expiresAt = new Date(data.expires_at).getTime()
      if (expiresAt > Date.now()) {
        return data.value as T
      } else {
        // Expired, delete it
        await supabase.from('cache_entries').delete().eq('key', key)
      }
    }
  } catch (error) {
    // Supabase failed, try memory cache
    console.warn('Cache DB lookup failed, using memory cache:', error)
  }
  
  // Fallback to memory cache
  const entry = memoryCache.get(key)
  if (entry && entry.expiresAt > Date.now()) {
    return entry.value as T
  }
  
  if (entry) {
    // Expired, remove it
    memoryCache.delete(key)
  }
  
  return null
}

/**
 * Set cached value
 */
export async function setCached<T>(
  key: string,
  value: T,
  ttlSeconds: number = 600
): Promise<void> {
  const expiresAt = Date.now() + ttlSeconds * 1000
  
  try {
    // Try Supabase cache table first
    const supabase = await createClient()
    await supabase
      .from('cache_entries')
      .upsert({
        key,
        value,
        expires_at: new Date(expiresAt).toISOString(),
        created_at: new Date().toISOString(),
      })
  } catch (error) {
    // Supabase failed, use memory cache
    console.warn('Cache DB write failed, using memory cache:', error)
  }
  
  // Always update memory cache as fallback
  memoryCache.set(key, {
    key,
    value,
    expiresAt,
    createdAt: Date.now(),
  })
  
  // Clean up expired entries periodically (keep last 1000)
  if (memoryCache.size > 1000) {
    const now = Date.now()
    for (const [k, v] of memoryCache.entries()) {
      if (v.expiresAt < now) {
        memoryCache.delete(k)
      }
    }
  }
}

/**
 * Router cache key
 */
export function getRouterCacheKey(message: string, userId?: string): string {
  return generateCacheKey('router', message, {
    userContextVersion: userId ? 'v1' : 'demo', // Simple versioning
  })
}

/**
 * Get cached router output
 */
export async function getCachedRouterOutput(
  message: string,
  userId?: string
): Promise<RouterOutput | null> {
  const key = getRouterCacheKey(message, userId)
  return getCached<RouterOutput>(key, 600) // 10 minutes
}

/**
 * Set cached router output
 */
export async function setCachedRouterOutput(
  message: string,
  routerOutput: RouterOutput,
  userId?: string
): Promise<void> {
  const key = getRouterCacheKey(message, userId)
  await setCached(key, routerOutput, 600) // 10 minutes
}

/**
 * Clarifier cache key
 */
export function getClarifierCacheKey(message: string, routerOutput: RouterOutput): string {
  return generateCacheKey('clarifier', message, {
    mode: routerOutput.mode,
    domain: routerOutput.domain,
    actionability: routerOutput.actionability,
  })
}

/**
 * Get cached clarifier output
 */
export async function getCachedClarifier(
  message: string,
  routerOutput: RouterOutput
): Promise<any | null> {
  const key = getClarifierCacheKey(message, routerOutput)
  return getCached(key, 600) // 10 minutes
}

/**
 * Set cached clarifier output
 */
export async function setCachedClarifier(
  message: string,
  routerOutput: RouterOutput,
  clarification: any
): Promise<void> {
  const key = getClarifierCacheKey(message, routerOutput)
  await setCached(key, clarification, 600) // 10 minutes
}

/**
 * Planner cache key (PREPARE only)
 */
export function getPlannerCacheKey(
  message: string,
  mode: string,
  domain: string,
  memoryDigest?: string
): string {
  return generateCacheKey('planner', message, {
    mode,
    domain,
    memoryDigest: memoryDigest || 'none',
  })
}

/**
 * Get cached plan
 */
export async function getCachedPlan(
  message: string,
  mode: string,
  domain: string,
  memoryDigest?: string
): Promise<ExecutionPlanCanonical | null> {
  const key = getPlannerCacheKey(message, mode, domain, memoryDigest)
  return getCached<ExecutionPlanCanonical>(key, 1800) // 30 minutes
}

/**
 * Set cached plan
 */
export async function setCachedPlan(
  message: string,
  mode: string,
  domain: string,
  plan: ExecutionPlanCanonical,
  memoryDigest?: string
): Promise<void> {
  const key = getPlannerCacheKey(message, mode, domain, memoryDigest)
  await setCached(key, plan, 1800) // 30 minutes
}

/**
 * Conversation turn dedupe key
 */
export function getConversationDedupeKey(userId: string, message: string): string {
  return generateCacheKey('conv_dedup', message, { userId })
}

/**
 * Check if conversation turn is duplicate (within 30s)
 */
export async function isDuplicateConversationTurn(
  userId: string,
  message: string
): Promise<{ isDuplicate: boolean; cachedResponse?: any }> {
  const key = getConversationDedupeKey(userId, message)
  const cached = await getCached(key, 30) // 30 seconds
  
  if (cached) {
    return { isDuplicate: true, cachedResponse: cached }
  }
  
  return { isDuplicate: false }
}

/**
 * Cache conversation turn response
 */
export async function cacheConversationTurn(
  userId: string,
  message: string,
  response: any
): Promise<void> {
  const key = getConversationDedupeKey(userId, message)
  await setCached(key, response, 30) // 30 seconds
}

/**
 * Clear cache (for testing)
 */
export async function clearCache(prefix?: string): Promise<void> {
  if (prefix) {
    // Clear specific prefix
    for (const key of memoryCache.keys()) {
      if (key.startsWith(prefix)) {
        memoryCache.delete(key)
      }
    }
  } else {
    // Clear all
    memoryCache.clear()
  }
  
  // Also clear DB cache
  try {
    const supabase = await createClient()
    if (prefix) {
      await supabase.from('cache_entries').delete().like('key', `${prefix}%`)
    } else {
      await supabase.from('cache_entries').delete().neq('key', '') // Delete all
    }
  } catch (error) {
    console.warn('Failed to clear DB cache:', error)
  }
}
