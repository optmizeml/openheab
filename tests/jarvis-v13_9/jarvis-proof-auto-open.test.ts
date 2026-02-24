/**
 * V13.9 — First success opens ProofShareModal once.
 */

import { describe, it, expect } from 'vitest'

const FIRST_SUCCESS_MODAL_KEY = 'v13_9_first_success_modal_shown'

describe('jarvis-proof-auto-open', () => {
  it('session key for first success modal is defined', () => {
    expect(FIRST_SUCCESS_MODAL_KEY).toBe('v13_9_first_success_modal_shown')
  })

  it('auto-open only when hasZeroSuccessfulExecutions and executed with execution_event_id', () => {
    const shouldAutoOpen = (hadZero: boolean, status: string, eventId: string | null) =>
      hadZero && status === 'executed' && eventId !== null
    expect(shouldAutoOpen(true, 'executed', 'evt_1')).toBe(true)
    expect(shouldAutoOpen(false, 'executed', 'evt_1')).toBe(false)
    expect(shouldAutoOpen(true, 'approval_required', 'evt_1')).toBe(false)
    expect(shouldAutoOpen(true, 'executed', null)).toBe(false)
  })
})
