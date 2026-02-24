/**
 * Test Timeout Helpers
 * 
 * Global timeouts for all async test helpers
 */

export const TEST_TIMEOUTS = {
  // Server startup
  SERVER_START: 30000, // 30 seconds
  SERVER_HEALTH_CHECK: 5000, // 5 seconds per check
  
  // API requests
  API_REQUEST: 10000, // 10 seconds
  HEALTH_CHECK: 5000, // 5 seconds
  
  // Playwright
  PLAYWRIGHT_TIMEOUT: 30000, // 30 seconds
  PLAYWRIGHT_NAVIGATION: 20000, // 20 seconds
  
  // Test scenarios
  SCENARIO_TIMEOUT: 60000, // 60 seconds per scenario
  
  // Watchdog interval
  WATCHDOG_INTERVAL: 5000, // 5 seconds
}

/**
 * Create AbortController with timeout
 */
export function createTimeoutController(timeoutMs: number): AbortController {
  const controller = new AbortController()
  
  setTimeout(() => {
    controller.abort()
  }, timeoutMs)
  
  return controller
}

/**
 * Wait with timeout
 */
export function waitWithTimeout(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      resolve()
    }, ms)
    
    if (signal) {
      signal.addEventListener('abort', () => {
        clearTimeout(timeout)
        reject(new Error(`Timeout after ${ms}ms`))
      })
    }
  })
}

/**
 * Fetch with timeout
 */
export async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs: number = TEST_TIMEOUTS.API_REQUEST
): Promise<Response> {
  const controller = createTimeoutController(timeoutMs)
  
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    })
    return response
  } catch (error: any) {
    if (error.name === 'AbortError') {
      throw new Error(`Request to ${url} timed out after ${timeoutMs}ms`)
    }
    throw error
  }
}
