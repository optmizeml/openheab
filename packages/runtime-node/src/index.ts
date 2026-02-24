/**
 * Runtime Node — Entry Point
 */

import { RuntimeServer } from './server'
import type { RuntimeConfig } from './types'

const config: RuntimeConfig = {
  port: parseInt(process.env.RUNTIME_NODE_PORT || '3001', 10),
  baseUrl: process.env.EXECUTIONOS_BASE_URL || 'http://localhost:3000',
  deviceToken: process.env.DEVICE_TOKEN || undefined,
  browserProfilePath: process.env.BROWSER_PROFILE_PATH || undefined,
  dbPath: process.env.RUNTIME_DB_PATH || './runtime.db',
}

const server = new RuntimeServer(config)

async function main() {
  await server.start()

  // Process queue every 5 seconds
  setInterval(() => {
    server.processQueue().catch(console.error)
  }, 5000)

  // Graceful shutdown
  process.on('SIGTERM', async () => {
    await server.stop()
    process.exit(0)
  })
  process.on('SIGINT', async () => {
    await server.stop()
    process.exit(0)
  })
}

main().catch(console.error)
