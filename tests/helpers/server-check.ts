/**
 * Dev Server Check
 * 
 * Explicit checks for dev server availability with clear errors
 */

import { fetchWithTimeout, TEST_TIMEOUTS } from './test-timeouts'

const SERVER_URL = process.env.TEST_SERVER_URL || 'http://localhost:3000'
const MAX_RETRIES = 10
const RETRY_DELAY = 2000 // 2 seconds

export interface ServerStatus {
  available: boolean
  url: string
  error?: string
  responseTime?: number
}

/**
 * Check if dev server is reachable
 */
export async function checkServerHealth(): Promise<ServerStatus> {
  const startTime = Date.now()
  
  try {
    const response = await fetchWithTimeout(
      `${SERVER_URL}/api/healthz`,
      {},
      TEST_TIMEOUTS.HEALTH_CHECK
    )
    
    const responseTime = Date.now() - startTime
    
    if (response.ok) {
      return {
        available: true,
        url: SERVER_URL,
        responseTime,
      }
    } else {
      return {
        available: false,
        url: SERVER_URL,
        error: `Server returned status ${response.status}`,
        responseTime,
      }
    }
  } catch (error: any) {
    const responseTime = Date.now() - startTime
    
    return {
      available: false,
      url: SERVER_URL,
      error: error.message || 'Server not reachable',
      responseTime,
    }
  }
}

/**
 * Wait for dev server to be available
 */
export async function waitForServer(
  maxWaitMs: number = TEST_TIMEOUTS.SERVER_START,
  onCheck?: (attempt: number, status: ServerStatus) => void
): Promise<ServerStatus> {
  const startTime = Date.now()
  let attempt = 0
  
  while (Date.now() - startTime < maxWaitMs) {
    attempt++
    
    const status = await checkServerHealth()
    
    if (onCheck) {
      onCheck(attempt, status)
    }
    
    if (status.available) {
      return status
    }
    
    // Wait before retry
    await new Promise(resolve => setTimeout(resolve, RETRY_DELAY))
  }
  
  // Final check
  const finalStatus = await checkServerHealth()
  
  if (!finalStatus.available) {
    throw new Error(
      `Dev server not available after ${maxWaitMs}ms. ` +
      `Last error: ${finalStatus.error}. ` +
      `Make sure to run: npm run dev`
    )
  }
  
  return finalStatus
}

/**
 * Assert server is available (throws if not)
 */
export async function assertServerAvailable(): Promise<void> {
  const status = await checkServerHealth()
  
  if (!status.available) {
    throw new Error(
      `Dev server is not available at ${SERVER_URL}. ` +
      `Error: ${status.error}. ` +
      `Please start the dev server with: npm run dev`
    )
  }
}
