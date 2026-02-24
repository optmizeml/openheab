/**
 * No silent pause: every pause must have reason, message, nextStep.
 * Contract: normalizePausePayload and buildUserInputRequestedData always return valid payload.
 */

import { describe, it, expect } from 'vitest'
import {
  normalizePausePayload,
  buildUserInputRequestedData,
  PAUSE_REASONS,
  type PauseReason,
} from '@/lib/executeos/pause-reasons'

describe('Pause always has reason', () => {
  it('normalizePausePayload returns reason, message, nextStep for valid data', () => {
    const out = normalizePausePayload({
      reason: 'approval_required',
      message: 'Approve this step to continue.',
      nextStep: 'Click Approve or edit the plan.',
    })
    expect(out.reason).toBe('approval_required')
    expect(out.message).toBe('Approve this step to continue.')
    expect(out.nextStep).toBe('Click Approve or edit the plan.')
  })

  it('normalizePausePayload applies fallback when data is null', () => {
    const out = normalizePausePayload(null)
    expect(typeof out.reason).toBe('string')
    expect(out.reason).toBe('missing_context')
    expect(typeof out.message).toBe('string')
    expect(out.message.length).toBeGreaterThan(0)
    expect(typeof out.nextStep).toBe('string')
    expect(out.nextStep.length).toBeGreaterThan(0)
  })

  it('normalizePausePayload applies fallback when message is missing', () => {
    const out = normalizePausePayload({ reason: 'captcha' })
    expect(out.reason).toBe('captcha')
    expect(typeof out.message).toBe('string')
    expect(out.message.length).toBeGreaterThan(0)
    expect(typeof out.nextStep).toBe('string')
  })

  it('buildUserInputRequestedData returns reason, message, nextStep', () => {
    const out = buildUserInputRequestedData({
      reason: 'clarify',
      message: 'What would you like me to do?',
      nextStep: 'Reply with your request.',
    })
    expect(out.reason).toBe('clarify')
    expect(out.message).toBe('What would you like me to do?')
    expect(out.nextStep).toBe('Reply with your request.')
  })

  it('buildUserInputRequestedData uses fallback when fields missing', () => {
    const out = buildUserInputRequestedData({})
    expect(typeof out.reason).toBe('string')
    expect(typeof out.message).toBe('string')
    expect(typeof out.nextStep).toBe('string')
  })

  it('PAUSE_REASONS includes required reasons', () => {
    const required: PauseReason[] = [
      'clarify',
      'pair_browser',
      'captcha',
      'two_factor',
      'confirm_payment',
      'human_takeover',
      'missing_context',
      'plan_mismatch',
      'approval_required',
      'stream_offline',
    ]
    required.forEach((r) => expect(PAUSE_REASONS).toContain(r))
  })
})
