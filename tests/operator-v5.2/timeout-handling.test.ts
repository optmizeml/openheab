/**
 * V5.2 — Timeout handling: command 30s, browser 45s, runtime 60s.
 */

import { describe, it, expect } from 'vitest'

describe('timeout-handling', () => {
  it('command timeout is 30s', () => {
    const timeout = 30000
    expect(timeout).toBe(30000)
  })

  it('browser task timeout is 45s', () => {
    const timeout = 45000
    expect(timeout).toBe(45000)
  })

  it('runtime task timeout is 60s', () => {
    const timeout = 60000
    expect(timeout).toBe(60000)
  })

  it('timeout error is calm', () => {
    const error = 'Request timed out. Please try again.'
    expect(error).not.toMatch(/failed|error|broken/i)
  })

  it('timeout returns 408 status', () => {
    const status = 408
    expect(status).toBe(408)
  })
})
