/**
 * PUBLIC ENDPOINT CACHE — LRU cache for public endpoints (edge-friendly)
 */

interface CacheEntry<T> {
  value: T
  expiresAt: number
}

class LRUCache<K, V> {
  private cache: Map<K, CacheEntry<V>>
  private maxSize: number

  constructor(maxSize: number = 1000) {
    this.cache = new Map()
    this.maxSize = maxSize
  }

  get(key: K): V | null {
    const entry = this.cache.get(key)
    if (!entry) return null

    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key)
      return null
    }

    // Move to end (LRU)
    this.cache.delete(key)
    this.cache.set(key, entry)
    return entry.value
  }

  set(key: K, value: V, ttlMs: number): void {
    // Remove oldest if at capacity
    if (this.cache.size >= this.maxSize && !this.cache.has(key)) {
      const firstKey = this.cache.keys().next().value
      if (firstKey) this.cache.delete(firstKey)
    }

    this.cache.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    })
  }

  delete(key: K): void {
    this.cache.delete(key)
  }

  clear(): void {
    this.cache.clear()
  }
}

// Global cache instances
const referenceCache = new LRUCache<string, any>(500)
const receiptCache = new LRUCache<string, any>(500)
const compatibilityCache = new LRUCache<string, any>(200)
const reputationCache = new LRUCache<string, any>(200)

const CACHE_TTL_MS = {
  reference: 60 * 1000, // 60s
  receipt: 300 * 1000, // 300s
  compatibility: 120 * 1000, // 120s
  reputation: 300 * 1000, // 300s
}

export function getCachedReference(executionEventId: string): any | null {
  return referenceCache.get(executionEventId)
}

export function setCachedReference(executionEventId: string, value: any): void {
  referenceCache.set(executionEventId, value, CACHE_TTL_MS.reference)
}

export function getCachedReceipt(receiptHash: string): any | null {
  return receiptCache.get(receiptHash)
}

export function setCachedReceipt(receiptHash: string, value: any): void {
  receiptCache.set(receiptHash, value, CACHE_TTL_MS.receipt)
}

export function getCachedCompatibility(orgFingerprint: string): any | null {
  return compatibilityCache.get(orgFingerprint)
}

export function setCachedCompatibility(orgFingerprint: string, value: any): void {
  compatibilityCache.set(orgFingerprint, value, CACHE_TTL_MS.compatibility)
}

export function getCachedReputation(orgFingerprint: string): any | null {
  return reputationCache.get(orgFingerprint)
}

export function setCachedReputation(orgFingerprint: string, value: any): void {
  reputationCache.set(orgFingerprint, value, CACHE_TTL_MS.reputation)
}

/**
 * Invalidate cache when irreversible event or guardian mode changes
 */
export function invalidatePublicCaches(reason: 'irreversible_event' | 'guardian_mode' | 'org_override'): void {
  // Clear all caches on significant changes
  referenceCache.clear()
  receiptCache.clear()
  compatibilityCache.clear()
  reputationCache.clear()
}
