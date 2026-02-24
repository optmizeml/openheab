/**
 * MIRROR WORKER — HTTP Server (Health, Ready, Metrics)
 */

import express from 'express'
import type { MirrorWorker } from './worker'

export function createServer(worker: MirrorWorker): express.Application {
  const app = express()

  app.use(express.json())

  // Health endpoint
  app.get('/health', (req, res) => {
    const health = worker.getHealth()
    const statusCode = health.status === 'healthy' ? 200 : 503
    res.status(statusCode).json(health)
  })

  // Ready endpoint (for Kubernetes)
  app.get('/ready', (req, res) => {
    const health = worker.getHealth()
    if (health.status === 'healthy' && !health.replayInProgress) {
      res.status(200).json({ ready: true })
    } else {
      res.status(503).json({ ready: false, reason: health.status })
    }
  })

  // Metrics endpoint (Prometheus format)
  app.get('/metrics', (req, res) => {
    const health = worker.getHealth()
    const metrics = [
      `# HELP mirror_worker_events_processed Total number of events processed`,
      `# TYPE mirror_worker_events_processed counter`,
      `mirror_worker_events_processed ${health.eventsProcessed}`,
      ``,
      `# HELP mirror_worker_uptime_seconds Worker uptime in seconds`,
      `# TYPE mirror_worker_uptime_seconds gauge`,
      `mirror_worker_uptime_seconds ${health.uptime}`,
      ``,
      `# HELP mirror_worker_errors_total Total number of errors`,
      `# TYPE mirror_worker_errors_total counter`,
      `mirror_worker_errors_total ${health.errors.length}`,
      ``,
      `# HELP mirror_worker_replay_in_progress Whether replay is in progress`,
      `# TYPE mirror_worker_replay_in_progress gauge`,
      `mirror_worker_replay_in_progress ${health.replayInProgress ? 1 : 0}`,
    ].join('\n')

    res.set('Content-Type', 'text/plain')
    res.send(metrics)
  })

  return app
}
