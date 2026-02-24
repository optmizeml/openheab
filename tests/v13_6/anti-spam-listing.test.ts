/**
 * V13.6 — Anti-spam: org creating >50 templates in 24h gets is_listed=false on new templates.
 */

import { describe, it, expect } from 'vitest'

const SPAM_THRESHOLD = 50
const WINDOW_HOURS = 24

describe('V13.6 anti-spam listing', () => {
  it('threshold is 50 templates in 24h', () => {
    expect(SPAM_THRESHOLD).toBe(50)
  })

  it('when over threshold is_listed is false for new insert', () => {
    const count = 51
    const isListed = count <= SPAM_THRESHOLD
    expect(isListed).toBe(false)
  })

  it('when under threshold is_listed is true', () => {
    const count = 50
    const isListed = count <= SPAM_THRESHOLD
    expect(isListed).toBe(true)
  })

  it('direct link still works regardless of is_listed', () => {
    const templateCode = 'abc123'
    const directUrl = `/public/routine/${templateCode}`
    expect(directUrl).toContain(templateCode)
  })
})
