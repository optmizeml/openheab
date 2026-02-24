/**
 * Heuristic memory guard for test suites.
 * Call at start of describe to fail fast if process is already using >N MB (rough).
 * Only active when TEST_MEMORY_GUARD_MB is set.
 */
const DEFAULT_MB = 512
const guardKey = Symbol.for('executeos.memoryGuard')

export function getApproxHeapMB(): number {
  if (typeof process?.memoryUsage !== 'function') return 0
  const u = process.memoryUsage()
  return Math.round((u.heapUsed + (u.external || 0)) / 1024 / 1024)
}

export function memoryGuardSuite(maxMB?: number): void {
  const limit = maxMB ?? parseInt(process.env.TEST_MEMORY_GUARD_MB || '0', 10)
  if (limit <= 0) return
  const before = getApproxHeapMB()
  if (before > limit) {
    throw new Error(
      `[memory-guard] Suite started with ~${before} MB heap (limit ${limit} MB). Reduce module-scope data or increase limit.`
    )
  }
  const key = guardKey as unknown as { before?: number }
  key.before = before
}

export function memoryGuardTeardown(maxMB?: number): void {
  const limit = maxMB ?? parseInt(process.env.TEST_MEMORY_GUARD_MB || '0', 10)
  if (limit <= 0) return
  const after = getApproxHeapMB()
  if (after > limit) {
    console.warn(`[memory-guard] Suite left ~${after} MB heap (limit ${limit} MB). Consider clearing refs in afterEach.`)
  }
}
