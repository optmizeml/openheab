/**
 * Random Mock Helper
 * 
 * Provides seeded RNG for deterministic tests
 */

import { vi } from 'vitest'

let seed = 12345

/**
 * Seeded random number generator (LCG)
 */
function seededRandom(): number {
  seed = (seed * 9301 + 49297) % 233280
  return seed / 233280
}

/**
 * Setup seeded random for tests
 */
export function useSeededRandom(initialSeed: number = 12345) {
  seed = initialSeed
  
  // Mock Math.random
  vi.spyOn(Math, 'random').mockImplementation(() => seededRandom())
  
  return {
    reset: (newSeed: number = initialSeed) => {
      seed = newSeed
    },
    getSeed: () => seed,
  }
}

/**
 * Restore Math.random
 */
export function restoreRandom() {
  vi.spyOn(Math, 'random').mockRestore()
}

/**
 * Shuffle array deterministically
 */
export function seededShuffle<T>(array: T[], seedValue?: number): T[] {
  if (seedValue !== undefined) {
    seed = seedValue
  }
  
  const result = [...array]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(seededRandom() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]]
  }
  return result
}
