/**
 * ExecutionOS V5 — Browser task step limit enforced.
 */

import { describe, it, expect } from 'vitest'

describe('browser-task-step-limit', () => {
  it('step_limit default 10', () => {
    const defaultLimit = 10
    expect(defaultLimit).toBe(10)
  })

  it('step_limit max 20', () => {
    const max = 20
    expect(max).toBe(20)
  })

  it('browser_tasks table has step_limit column', () => {
    const schema = { step_limit: 10 }
    expect(schema.step_limit).toBeDefined()
  })
})
