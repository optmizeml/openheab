/**
 * Test Watchdog
 * 
 * Prints progress every N seconds to show where tests are
 */

export interface Watchdog {
  start(message: string): void
  log(message: string): void
  stop(): void
}

export function createWatchdog(name: string, intervalMs: number = 5000): Watchdog {
  let intervalId: NodeJS.Timeout | null = null
  let lastMessage = ''
  let startTime = Date.now()
  
  const printStatus = () => {
    const elapsed = Math.floor((Date.now() - startTime) / 1000)
    console.log(`[${name}] [${elapsed}s] ${lastMessage}`)
  }
  
  return {
    start(message: string) {
      lastMessage = message
      startTime = Date.now()
      console.log(`[${name}] Starting: ${message}`)
      
      intervalId = setInterval(() => {
        printStatus()
      }, intervalMs)
    },
    
    log(message: string) {
      lastMessage = message
      console.log(`[${name}] ${message}`)
    },
    
    stop() {
      if (intervalId) {
        clearInterval(intervalId)
        intervalId = null
      }
      const elapsed = Math.floor((Date.now() - startTime) / 1000)
      console.log(`[${name}] Stopped after ${elapsed}s`)
    },
  }
}
