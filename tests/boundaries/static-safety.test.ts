/**
 * Static safety: routes/pages that use DB or cookies must export dynamic = 'force-dynamic'.
 * Runs scripts/check-static-safety.ts; must pass for CI.
 */

import { describe, it, expect } from 'vitest'
import { spawnSync } from 'child_process'

describe('Static safety', () => {
  it('all dynamic routes and pages are marked (no build-time DB/cookies)', () => {
    const result = spawnSync('npx', ['tsx', 'scripts/check-static-safety.ts'], {
      encoding: 'utf-8',
      cwd: process.cwd(),
    })
    expect(result.status).toBe(0)
    expect(result.stderr).not.toMatch(/do not export dynamic/)
    expect(result.stdout).toMatch(/OK/)
  })
})
