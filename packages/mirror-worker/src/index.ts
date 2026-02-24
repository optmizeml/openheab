/**
 * MIRROR WORKER — Entry Point
 */

import { MirrorWorker } from './worker'
import { createServer } from './server'
import { SQLiteAdapter } from './adapters/sqlite-adapter'
import { PostgresAdapter } from './adapters/postgres-adapter'
import type { MirrorWorkerConfig, LocalAdapter } from './types'

async function main() {
  const organizationId = process.env.EXECUTIONOS_ORGANIZATION_ID
  const externalSystem = process.env.EXECUTIONOS_EXTERNAL_SYSTEM
  const executionosApiUrl = process.env.EXECUTIONOS_API_URL || 'https://api.executionos.com'

  if (!organizationId || !externalSystem) {
    throw new Error(
      'EXECUTIONOS_ORGANIZATION_ID and EXECUTIONOS_EXTERNAL_SYSTEM must be set'
    )
  }

  // Initialize adapter based on DATABASE_URL
  let adapter: LocalAdapter
  const databaseUrl = process.env.DATABASE_URL

  if (databaseUrl && databaseUrl.startsWith('postgres://')) {
    adapter = new PostgresAdapter({
      connectionString: databaseUrl,
      schema: process.env.DATABASE_SCHEMA || 'public',
    })
    console.log('[MirrorWorker] Using Postgres adapter')
  } else {
    const dbPath = process.env.SQLITE_DB_PATH || './mirror-worker.db'
    adapter = new SQLiteAdapter({ dbPath })
    console.log(`[MirrorWorker] Using SQLite adapter: ${dbPath}`)
  }

  // Build config
  const config: MirrorWorkerConfig = {
    organizationId,
    externalSystem,
    executionosApiUrl,
    adapter,
    subjectTypes: process.env.SUBJECT_TYPES?.split(','),
    finalityLevels: process.env.FINALITY_LEVELS?.split(',') as
      | Array<'soft' | 'firm' | 'irreversible'>
      | undefined,
    replayOnBoot: process.env.REPLAY_ON_BOOT !== 'false',
    healthCheckPort: parseInt(process.env.HEALTH_CHECK_PORT || '3000', 10),
  }

  // Create worker
  const worker = new MirrorWorker(config)

  // Start worker
  await worker.start()

  // Start HTTP server
  const app = createServer(worker)
  const port = config.healthCheckPort
  app.listen(port, () => {
    console.log(`[MirrorWorker] HTTP server listening on port ${port}`)
    console.log(`[MirrorWorker] Health: http://localhost:${port}/health`)
    console.log(`[MirrorWorker] Ready: http://localhost:${port}/ready`)
    console.log(`[MirrorWorker] Metrics: http://localhost:${port}/metrics`)
  })

  // Graceful shutdown
  process.on('SIGTERM', async () => {
    console.log('[MirrorWorker] SIGTERM received, shutting down...')
    await worker.stop()
    process.exit(0)
  })

  process.on('SIGINT', async () => {
    console.log('[MirrorWorker] SIGINT received, shutting down...')
    await worker.stop()
    process.exit(0)
  })
}

main().catch((e) => {
  console.error('[MirrorWorker] Fatal error:', e)
  process.exit(1)
})
