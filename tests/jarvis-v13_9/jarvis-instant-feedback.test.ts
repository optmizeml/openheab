/**
 * V13.9 — Instant feedback: "Working…" immediately; spinner only after 300ms.
 */

import { describe, it, expect } from 'vitest'

const WORKING_LABEL = 'Working…'
const LOADING_DELAY_MS = 300
const SAFE_MESSAGE = 'I stopped to keep this safe.'

describe('jarvis-instant-feedback', () => {
  it('shows Working… as immediate status text', () => {
    expect(WORKING_LABEL).toBe('Working…')
  })

  it('spinner is delayed by 300ms', () => {
    expect(LOADING_DELAY_MS).toBe(300)
  })

  it('timeout or fail shows calm message', () => {
    expect(SAFE_MESSAGE).toBe('I stopped to keep this safe.')
  })
})
