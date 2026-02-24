/**
 * Test Wrapper Helper
 * 
 * Wraps test functions with timeout and watchdog logging
 */

import { TEST_TIMEOUTS } from './test-timeouts'
import { Watchdog } from './watchdog'

export function wrapTestWithTimeout<T extends (...args: any[]) => Promise<any>>(
  testFn: T,
  testName: string,
  watchdog: Watchdog,
  timeoutMs: number = TEST_TIMEOUTS.SCENARIO_TIMEOUT
): T {
  return (async (...args: any[]) => {
    watchdog.log(`Starting ${testName}`)
    
    const result = await Promise.race([
      testFn(...args),
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error(`Test "${testName}" timeout after ${timeoutMs}ms`)), timeoutMs)
      ),
    ]) as any

    watchdog.log(`${testName} completed, validating results...`)
    return result
  }) as T
}

/**
 * Run a test scenario with watchdog logging
 */
export async function runTestScenario(
  watchdog: Watchdog,
  scenarioName: string,
  scenarioFn: () => Promise<void>
): Promise<void> {
  watchdog.log(`Starting scenario: ${scenarioName}`)
  try {
    await scenarioFn()
    watchdog.log(`Scenario completed: ${scenarioName}`)
  } catch (error) {
    watchdog.log(`Scenario failed: ${scenarioName} - ${error}`)
    throw error
  }
}
