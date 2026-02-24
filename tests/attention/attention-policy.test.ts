/**
 * Attention policy: UI behavior based on level.
 */

import { describe, it, expect } from 'vitest'
import { getAttentionPolicy, shouldShowFeedEvent, shouldCollapseExplanation, shouldShowNextStepProminently, shouldMinimizeSuccessfulEvents } from '@/lib/attention/attention-policy'
import { isInterruption } from '@/lib/attention/interruptions'

describe('attention-policy', () => {
  it('observe: full verbosity, expanded explanation, prominent next step', () => {
    const policy = getAttentionPolicy('observe')
    expect(policy.feedVerbosity).toBe('full')
    expect(policy.explanationCollapsed).toBe(false)
    expect(policy.showNextStepProminently).toBe(true)
    expect(policy.minimalSuccessfulEvents).toBe(false)
    expect(policy.hideNormalEvents).toBe(false)
  })

  it('assist: important verbosity, collapsed explanation', () => {
    const policy = getAttentionPolicy('assist')
    expect(policy.feedVerbosity).toBe('important')
    expect(policy.explanationCollapsed).toBe(true)
    expect(policy.showNextStepProminently).toBe(false)
  })

  it('rely: changes verbosity, minimal successful events', () => {
    const policy = getAttentionPolicy('rely')
    expect(policy.feedVerbosity).toBe('changes')
    expect(policy.minimalSuccessfulEvents).toBe(true)
    expect(policy.hideNormalEvents).toBe(false)
  })

  it('delegate: interruptions only, hide normal events', () => {
    const policy = getAttentionPolicy('delegate')
    expect(policy.feedVerbosity).toBe('interruptions')
    expect(policy.hideNormalEvents).toBe(true)
  })

  it('shouldShowFeedEvent: observe shows all', () => {
    expect(shouldShowFeedEvent('observe', {
      status: 'executed',
      sourceType: 'sidecar',
      humanSummary: 'Step completed',
      reasonCode: null,
    })).toBe(true)
  })

  it('shouldShowFeedEvent: delegate hides normal, shows interruptions', () => {
    expect(shouldShowFeedEvent('delegate', {
      status: 'executed',
      sourceType: 'sidecar',
      humanSummary: 'Step completed',
      reasonCode: null,
    })).toBe(false)

    expect(shouldShowFeedEvent('delegate', {
      status: 'blocked',
      sourceType: 'sidecar',
      humanSummary: 'Manual login required',
      reasonCode: 'manual_login_required',
    })).toBe(true)
  })

  it('shouldShowFeedEvent: rely shows only changes/problems', () => {
    expect(shouldShowFeedEvent('rely', {
      status: 'executed',
      sourceType: 'sidecar',
      humanSummary: 'Step completed',
      reasonCode: null,
    })).toBe(false)

    expect(shouldShowFeedEvent('rely', {
      status: 'blocked',
      sourceType: 'sidecar',
      humanSummary: 'Execution blocked',
      reasonCode: 'blocked_guardian',
    })).toBe(true)
  })

  it('shouldShowFeedEvent: assist shows important events', () => {
    expect(shouldShowFeedEvent('assist', {
      status: 'executed',
      sourceType: 'sidecar',
      humanSummary: 'Step completed',
      reasonCode: null,
    })).toBe(false)

    expect(shouldShowFeedEvent('assist', {
      status: 'pending',
      sourceType: 'intent',
      humanSummary: 'Intent declared',
      reasonCode: null,
    })).toBe(true)
  })

  it('helper functions match policy', () => {
    expect(shouldCollapseExplanation('observe')).toBe(false)
    expect(shouldCollapseExplanation('assist')).toBe(true)
    expect(shouldShowNextStepProminently('observe')).toBe(true)
    expect(shouldShowNextStepProminently('assist')).toBe(false)
    expect(shouldMinimizeSuccessfulEvents('rely')).toBe(true)
    expect(shouldMinimizeSuccessfulEvents('observe')).toBe(false)
  })
})
