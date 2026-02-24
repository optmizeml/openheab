/**
 * PHASE 3: Stuck Run Recovery
 * 
 * Detects when a run is stuck and automatically switches to Recovery Mode
 * - Heartbeat every 10-20s
 * - If no progress 60s: switch to Recovery Mode
 * - Show what's blocked and present best next action
 */

export interface StuckRunDetector {
  requestId: string
  startTime: number
  lastProgressTime: number
  lastHeartbeatTime: number
  progressCount: number
  isStuck: boolean
  recoveryMode: boolean
}

export type BlockedBy = 'connector' | 'captcha' | 'missing_info' | 'model_failure' | 'unknown'

export interface RecoveryState {
  isRecoveryMode: boolean
  blockedBy?: BlockedBy
  blockedDetails?: string
  nextAction?: {
    action: string
    description: string
    requiresUser: boolean
  }
  estimatedTimeRemaining?: string
}

const STUCK_THRESHOLD_MS = 60000 // 60 seconds
const HEARTBEAT_INTERVAL_MS = 15000 // 15 seconds (between 10-20s)
const PROGRESS_TIMEOUT_MS = 30000 // 30 seconds without progress

const activeDetectors = new Map<string, StuckRunDetector>()

/**
 * Create a stuck run detector for a request
 */
export function createStuckRunDetector(requestId: string): StuckRunDetector {
  const now = Date.now()
  const detector: StuckRunDetector = {
    requestId,
    startTime: now,
    lastProgressTime: now,
    lastHeartbeatTime: now,
    progressCount: 0,
    isStuck: false,
    recoveryMode: false,
  }
  
  activeDetectors.set(requestId, detector)
  
  // Start heartbeat timer
  startHeartbeat(detector)
  
  return detector
}

/**
 * Record progress for a request
 */
export function recordProgress(requestId: string, progressType: 'router' | 'planning' | 'execution' | 'content'): void {
  const detector = activeDetectors.get(requestId)
  if (!detector) return
  
  detector.lastProgressTime = Date.now()
  detector.progressCount++
  detector.isStuck = false
  
  // Check if we should exit recovery mode
  if (detector.recoveryMode && detector.progressCount > 0) {
    detector.recoveryMode = false
  }
}

/**
 * Check if a request is stuck
 */
export function checkIfStuck(requestId: string): {
  isStuck: boolean
  recoveryState: RecoveryState | null
} {
  const detector = activeDetectors.get(requestId)
  if (!detector) {
    return { isStuck: false, recoveryState: null }
  }
  
  const now = Date.now()
  const timeSinceStart = now - detector.startTime
  const timeSinceProgress = now - detector.lastProgressTime
  
  // Check if stuck
  if (timeSinceProgress > PROGRESS_TIMEOUT_MS || timeSinceStart > STUCK_THRESHOLD_MS) {
    detector.isStuck = true
    
    // Enter recovery mode if not already
    if (!detector.recoveryMode) {
      detector.recoveryMode = true
      const recoveryState = determineRecoveryState(detector)
      return { isStuck: true, recoveryState }
    }
  }
  
  // If already in recovery mode, return current state
  if (detector.recoveryMode) {
    const recoveryState = determineRecoveryState(detector)
    return { isStuck: true, recoveryState }
  }
  
  return { isStuck: false, recoveryState: null }
}

/**
 * Get heartbeat message for stuck detection
 */
export function getHeartbeatMessage(requestId: string): string | null {
  const detector = activeDetectors.get(requestId)
  if (!detector) return null
  
  const now = Date.now()
  const timeSinceProgress = now - detector.lastProgressTime
  
  // If no progress for 20s, send "still working" message
  if (timeSinceProgress > 20000 && !detector.recoveryMode) {
    detector.lastHeartbeatTime = now
    return "Still working on this..."
  }
  
  return null
}

/**
 * Determine recovery state based on detector
 */
function determineRecoveryState(detector: StuckRunDetector): RecoveryState {
  const now = Date.now()
  const timeSinceStart = now - detector.startTime
  const timeSinceProgress = now - detector.lastProgressTime
  
  // Try to determine what's blocked
  let blockedBy: BlockedBy = 'unknown'
  let blockedDetails: string | undefined
  
  // If no progress at all, likely model failure or missing info
  if (detector.progressCount === 0) {
    if (timeSinceStart > 10000) {
      blockedBy = 'model_failure'
      blockedDetails = 'The model is taking longer than expected to respond'
    } else {
      blockedBy = 'missing_info'
      blockedDetails = 'Waiting for required information'
    }
  } else if (timeSinceProgress > PROGRESS_TIMEOUT_MS) {
    // Had progress but stopped - likely connector or captcha
    blockedBy = 'connector'
    blockedDetails = 'Waiting for connector response or user action'
  }
  
  // Determine next action
  let nextAction: RecoveryState['nextAction']
  
  switch (blockedBy) {
    case 'connector':
      nextAction = {
        action: 'check_connector',
        description: 'Check if connector is connected and working',
        requiresUser: true,
      }
      break
    case 'missing_info':
      nextAction = {
        action: 'provide_info',
        description: 'Provide the missing information',
        requiresUser: true,
      }
      break
    case 'model_failure':
      nextAction = {
        action: 'retry',
        description: 'Retry the request or try a simpler approach',
        requiresUser: false,
      }
      break
    default:
      nextAction = {
        action: 'wait',
        description: 'Continue waiting or cancel',
        requiresUser: true,
      }
  }
  
  // Estimate time remaining
  const estimatedTimeRemaining = timeSinceStart < 30000
    ? '30-60 seconds'
    : timeSinceStart < 60000
    ? '1-2 minutes'
    : '2+ minutes'
  
  return {
    isRecoveryMode: true,
    blockedBy,
    blockedDetails,
    nextAction,
    estimatedTimeRemaining,
  }
}

/**
 * Start heartbeat timer
 */
function startHeartbeat(detector: StuckRunDetector): void {
  const interval = setInterval(() => {
    const now = Date.now()
    const timeSinceProgress = now - detector.lastProgressTime
    
    // Check if stuck
    if (timeSinceProgress > PROGRESS_TIMEOUT_MS || (now - detector.startTime) > STUCK_THRESHOLD_MS) {
      detector.isStuck = true
      if (!detector.recoveryMode) {
        detector.recoveryMode = true
      }
    }
    
    // Clean up if request is very old (5 minutes)
    if (now - detector.startTime > 300000) {
      clearInterval(interval)
      activeDetectors.delete(detector.requestId)
    }
  }, HEARTBEAT_INTERVAL_MS)
}

/**
 * Clean up detector
 */
export function cleanupDetector(requestId: string): void {
  activeDetectors.delete(requestId)
}

/**
 * Get all active detectors (for monitoring)
 */
export function getActiveDetectors(): StuckRunDetector[] {
  return Array.from(activeDetectors.values())
}
