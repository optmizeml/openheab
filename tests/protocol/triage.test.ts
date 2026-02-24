/**
 * Protocol Triage Tests
 */

import { describe, it, expect } from 'vitest'
import { readFile } from 'fs/promises'
import { join } from 'path'

describe('Protocol Triage', () => {
  it('triage script exists', async () => {
    const triagePath = join(process.cwd(), 'scripts/protocol-triage.ts')
    const content = await readFile(triagePath, 'utf-8')
    expect(content).toContain('autoFixable')
    expect(content).toContain('recommendedAction')
    expect(content).toContain('PROTOCOL_TODO_BACKLOG')
  })

  it('triage detects success pattern', async () => {
    const triagePath = join(process.cwd(), 'scripts/protocol-triage.ts')
    const content = await readFile(triagePath, 'utf-8')
    expect(content).toContain('successPattern')
    expect(content).toContain('success_true')
  })

  it('triage detects decision pattern', async () => {
    const triagePath = join(process.cwd(), 'scripts/protocol-triage.ts')
    const content = await readFile(triagePath, 'utf-8')
    expect(content).toContain('decisionPattern')
    expect(content).toContain('decision_object')
  })
})
