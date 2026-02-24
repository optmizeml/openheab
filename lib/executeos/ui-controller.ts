/**
 * UI Controller: Consolidates all watchdog timing logic in one place.
 * 
 * Watchdogs:
 * - silence windows (1.5s, 5s, 15s)
 * - heartbeat missing detection
 * - reconnect decisions
 * 
 * UI components must not implement independent watchdog timers.
 * One controller = one behavior.
 */

import type { SubmissionClock } from './ui-model'
import type { SubmissionLock } from './submission-lock'

export interface WatchdogState {
  /** Time since submit (ms) */
  timeSinceSubmit: number
  /** Time since last event (ms) */
  timeSinceLastEvent: number
  /** Number of missed heartbeats */
  missedHeartbeats: number
  /** Connection state */
  connectionState: 'normal' | 'degraded' | 'recovery'
  /** Should show "Still connecting" banner? */
  showStillConnecting: boolean
  /** Should auto-reconnect stream? */
  shouldReconnect: boolean
}

export interface WatchdogInput {
  submissionClock: SubmissionClock
  submissionLock: SubmissionLock
  lastHeartbeatAt: number | null
  missedHeartbeats: number
  streamStatus: 'connected' | 'reconnecting' | 'offline' | ''
  eventsCount: number
  now: number
}

/**
 * Calculate watchdog state from inputs
 */
export function calculateWatchdogState(input: WatchdogInput): WatchdogState {
  const { submissionClock, submissionLock, lastHeartbeatAt, missedHeartbeats, streamStatus, eventsCount, now } = input

  const timeSinceSubmit = submissionClock.submittedAt ? now - submissionClock.submittedAt : 0
  const timeSinceLastEvent = submissionClock.lastEventAt ? now - submissionClock.lastEventAt : timeSinceSubmit

  // Calculate missed heartbeats if we have a heartbeat timestamp
  let calculatedMissedHeartbeats = missedHeartbeats
  if (lastHeartbeatAt) {
    const timeSinceHeartbeat = now - lastHeartbeatAt
    calculatedMissedHeartbeats = Math.floor(timeSinceHeartbeat / 2000) // Each heartbeat is 2s
  }

  // Determine connection state
  let connectionState: 'normal' | 'degraded' | 'recovery' = 'normal'
  if (submissionLock.locked && timeSinceSubmit > 5000 && timeSinceLastEvent > 5000 && eventsCount === 0) {
    connectionState = 'degraded'
  }
  if (submissionLock.locked && timeSinceSubmit > 15000 && timeSinceLastEvent > 15000) {
    connectionState = 'recovery'
  }

  // Show "Still connecting" banner after 1.5s with no events
  const showStillConnecting = submissionLock.locked && timeSinceSubmit >= 1500 && eventsCount === 0

  // Auto-reconnect if 2s passed with no events and stream is not already reconnecting/offline
  const shouldReconnect =
    submissionLock.locked &&
    timeSinceSubmit >= 2000 &&
    timeSinceLastEvent >= 2000 &&
    eventsCount === 0 &&
    streamStatus !== 'reconnecting' &&
    streamStatus !== 'offline'

  return {
    timeSinceSubmit,
    timeSinceLastEvent,
    missedHeartbeats: calculatedMissedHeartbeats,
    connectionState,
    showStillConnecting,
    shouldReconnect,
  }
}
