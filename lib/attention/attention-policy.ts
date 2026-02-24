/**
 * ATTENTION POLICY
 * 
 * Defines UI behavior based on attention level.
 * No settings or toggles — behavioral only.
 * 
 * observe: show full explanation, show next step prominently
 * assist: show explanation collapsed, highlight only if action required
 * rely: show only changes or problems, successful events minimal
 * delegate: hide normal events entirely, only interruptions surface
 */

import type { AttentionLevel } from './attention-level'
import { isInterruption } from './interruptions'

export interface AttentionPolicy {
  feedVerbosity: 'full' | 'important' | 'changes' | 'interruptions'
  explanationCollapsed: boolean
  showNextStepProminently: boolean
  minimalSuccessfulEvents: boolean
  hideNormalEvents: boolean
}

/**
 * Get attention policy for a level.
 */
export function getAttentionPolicy(level: AttentionLevel): AttentionPolicy {
  switch (level) {
    case 'observe':
      return {
        feedVerbosity: 'full',
        explanationCollapsed: false,
        showNextStepProminently: true,
        minimalSuccessfulEvents: false,
        hideNormalEvents: false,
      }
    case 'assist':
      return {
        feedVerbosity: 'important',
        explanationCollapsed: true,
        showNextStepProminently: false,
        minimalSuccessfulEvents: false,
        hideNormalEvents: false,
      }
    case 'rely':
      return {
        feedVerbosity: 'changes',
        explanationCollapsed: true,
        showNextStepProminently: false,
        minimalSuccessfulEvents: true,
        hideNormalEvents: false,
      }
    case 'delegate':
      return {
        feedVerbosity: 'interruptions',
        explanationCollapsed: true,
        showNextStepProminently: false,
        minimalSuccessfulEvents: true,
        hideNormalEvents: true,
      }
  }
}

/**
 * Should event be shown in feed based on attention level?
 */
export function shouldShowFeedEvent(
  level: AttentionLevel,
  event: {
    status: string
    sourceType: string
    humanSummary: string
    machineState?: Record<string, unknown> | null
    reasonCode?: string | null
  }
): boolean {
  const policy = getAttentionPolicy(level)

  // Interruptions always shown
  if (isInterruption(event)) {
    return true
  }

  // Delegate: only interruptions
  if (policy.hideNormalEvents) {
    return false
  }

  // Rely: only changes or problems
  if (policy.feedVerbosity === 'changes') {
    return event.status === 'blocked' || event.status === 'failed' || event.status === 'pending'
  }

  // Assist: important events + collapsible normal events
  if (policy.feedVerbosity === 'important') {
    return (
      event.status === 'blocked' ||
      event.status === 'failed' ||
      event.status === 'pending' ||
      event.sourceType === 'intent' ||
      event.sourceType === 'settlement'
    )
  }

  // Observe: show all
  return true
}

/**
 * Should explanation be collapsed?
 */
export function shouldCollapseExplanation(level: AttentionLevel): boolean {
  return getAttentionPolicy(level).explanationCollapsed
}

/**
 * Should next step be shown prominently?
 */
export function shouldShowNextStepProminently(level: AttentionLevel): boolean {
  return getAttentionPolicy(level).showNextStepProminently
}

/**
 * Should successful events be minimal?
 */
export function shouldMinimizeSuccessfulEvents(level: AttentionLevel): boolean {
  return getAttentionPolicy(level).minimalSuccessfulEvents
}
