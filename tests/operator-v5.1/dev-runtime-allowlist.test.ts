/**
 * V5.1 — Dev runtime: only allowlisted shell commands.
 */

import { describe, it, expect } from 'vitest'

const ALLOWLISTED_COMMANDS = [
  'npm test',
  'yarn test',
  'pnpm test',
  'git add',
  'git commit',
  'git push',
] as const

function isAllowlisted(command: string): boolean {
  const lower = command.toLowerCase().trim()
  return ALLOWLISTED_COMMANDS.some((allowed) => lower.startsWith(allowed.toLowerCase()))
}

describe('dev-runtime-allowlist', () => {
  it('test commands are allowlisted', () => {
    expect(ALLOWLISTED_COMMANDS).toContain('npm test')
    expect(ALLOWLISTED_COMMANDS).toContain('yarn test')
    expect(ALLOWLISTED_COMMANDS).toContain('pnpm test')
  })

  it('git commands are allowlisted', () => {
    expect(ALLOWLISTED_COMMANDS).toContain('git add')
    expect(ALLOWLISTED_COMMANDS).toContain('git commit')
    expect(ALLOWLISTED_COMMANDS).toContain('git push')
  })

  it('isAllowlisted accepts npm test', () => {
    expect(isAllowlisted('npm test')).toBe(true)
    expect(isAllowlisted('npm run test')).toBe(false) // Must start with exact match
  })

  it('isAllowlisted rejects arbitrary command', () => {
    expect(isAllowlisted('rm -rf /')).toBe(false)
    expect(isAllowlisted('curl http://evil.com')).toBe(false)
  })
})
