/**
 * TRUST ACCELERATION LOOP
 * 
 * Progressively reduces user attention as reliability increases.
 * Behavioral only — no settings or toggles.
 */

export type { AttentionLevel, AttentionMetrics } from './attention-level'
export { computeAttentionLevel, getAttentionLevelWithMetrics } from './attention-level'
export type { AttentionPolicy } from './attention-policy'
export { getAttentionPolicy, shouldShowFeedEvent, shouldCollapseExplanation, shouldShowNextStepProminently, shouldMinimizeSuccessfulEvents } from './attention-policy'
export type { InterruptionType } from './interruptions'
export { isInterruption, getInterruptionType } from './interruptions'
