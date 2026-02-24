/**
 * Cron orchestrator route: no cookies() at module scope; dynamic import does not throw.
 */

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'

const ROOT = process.cwd()
const ROUTE_PATH = join(ROOT, 'app/api/cron/orchestrator/route.ts')

describe('cron orchestrator', () => {
  it('orchestrator route module imports without throwing', async () => {
    await expect(import('@/app/api/cron/orchestrator/route')).resolves.toBeDefined()
  })

  it('orchestrator route does not use cookies() at module scope', () => {
    const content = readFileSync(ROUTE_PATH, 'utf-8')
    const lines = content.split('\n')
    const violations: { line: number; content: string }[] = []
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      const leadingSpaces = line.length - line.trimStart().length
      if (leadingSpaces <= 1 && /cookies\s*\(/.test(line)) {
        violations.push({ line: i + 1, content: line.trim() })
      }
    }
    expect(violations).toHaveLength(0)
  })
})
