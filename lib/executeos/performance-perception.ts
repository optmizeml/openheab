/**
 * PHASE J: Performance & Perception
 * 
 * Enforce:
 * - Immediate feedback (<150ms)
 * - Streaming for THINK/PREPARE
 * - "I'm working on it" reassurance
 * - No dead UI states
 * 
 * Speed must feel instant even when work continues.
 */

import { createClient } from '@/lib/supabase/server'

export interface ImmediateFeedback {
  type: 'status' | 'progress' | 'reassurance'
  message: string
  timestamp: number
}

/**
 * Generate immediate feedback message
 */
export function generateImmediateFeedback(
  mode: 'THINK' | 'PREPARE' | 'EXECUTE'
): ImmediateFeedback {
  const messages = {
    THINK: [
      "I'm on it.",
      "Writing...",
      "Creating that for you...",
    ],
    PREPARE: [
      "I'm on it.",
      "Planning...",
      "Creating a plan...",
    ],
    EXECUTE: [
      "I'm on it.",
      "Creating execution plan...",
      "Preparing to execute...",
    ],
  }

  const modeMessages = messages[mode]
  const randomMessage = modeMessages[Math.floor(Math.random() * modeMessages.length)]

  return {
    type: 'status',
    message: randomMessage,
    timestamp: Date.now(),
  }
}

/**
 * Check if immediate feedback is needed
 */
export function needsImmediateFeedback(
  startTime: number,
  threshold: number = 150
): boolean {
  return Date.now() - startTime >= threshold
}

/**
 * Generate progress updates
 */
export function generateProgressUpdate(
  progress: number,
  mode: 'THINK' | 'PREPARE' | 'EXECUTE'
): ImmediateFeedback {
  const messages = {
    THINK: [
      `Writing... ${Math.round(progress * 100)}%`,
      `Almost done... ${Math.round(progress * 100)}%`,
    ],
    PREPARE: [
      `Planning... ${Math.round(progress * 100)}%`,
      `Creating plan... ${Math.round(progress * 100)}%`,
    ],
    EXECUTE: [
      `Preparing... ${Math.round(progress * 100)}%`,
      `Setting up... ${Math.round(progress * 100)}%`,
    ],
  }

  const modeMessages = messages[mode]
  const randomMessage = modeMessages[Math.floor(Math.random() * modeMessages.length)]

  return {
    type: 'progress',
    message: randomMessage,
    timestamp: Date.now(),
  }
}

/**
 * Generate reassurance message
 */
export function generateReassurance(
  mode: 'THINK' | 'PREPARE' | 'EXECUTE',
  duration: number
): ImmediateFeedback | null {
  // Only show reassurance if taking longer than expected
  const thresholds = {
    THINK: 1000, // 1 second
    PREPARE: 2000, // 2 seconds
    EXECUTE: 3000, // 3 seconds
  }

  if (duration < thresholds[mode]) {
    return null
  }

  const messages = {
    THINK: [
      "This is taking a bit longer than usual. Still working on it...",
      "Almost there, just a moment...",
    ],
    PREPARE: [
      "Planning takes a moment. Still working...",
      "Creating a comprehensive plan. Almost done...",
    ],
    EXECUTE: [
      "Setting everything up. This may take a moment...",
      "Preparing execution. Almost ready...",
    ],
  }

  const modeMessages = messages[mode]
  const randomMessage = modeMessages[Math.floor(Math.random() * modeMessages.length)]

  return {
    type: 'reassurance',
    message: randomMessage,
    timestamp: Date.now(),
  }
}

/**
 * Ensure no dead UI states
 */
export function ensureNoDeadUI(
  startTime: number,
  lastUpdate: number,
  maxSilence: number = 2000
): {
  needsUpdate: boolean
  message?: string
} {
  const timeSinceLastUpdate = Date.now() - lastUpdate

  if (timeSinceLastUpdate > maxSilence) {
    return {
      needsUpdate: true,
      message: "Still working...",
    }
  }

  return { needsUpdate: false }
}
