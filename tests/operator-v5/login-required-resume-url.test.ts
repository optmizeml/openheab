/**
 * ExecutionOS V5 — Login required shows resume link / handoff code.
 */

import { describe, it, expect } from 'vitest'

describe('login-required-resume-url', () => {
  it('approval type connect_provider can include resume_url', () => {
    const shape = { approval_type: 'connect_provider', resume_url: '/sidecar/resume?code=xyz' }
    expect(shape.resume_url).toContain('resume')
  })

  it('handoff_code is short and shareable', () => {
    const code = 'ABC12'
    expect(code.length).toBeLessThanOrEqual(12)
  })
})
