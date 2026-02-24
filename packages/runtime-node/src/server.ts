/**
 * Runtime Node — HTTP Bridge Server
 */

import express, { type Request, type Response } from 'express'
import { RuntimeQueue } from './queue'
import { PlaywrightExecutor } from './executor'
import type { RuntimeConfig, EnqueuePlanRequest, ReportResultRequest } from './types'

const MAX_CONCURRENT_PAGES = 2

export class RuntimeServer {
  private app: express.Application
  private queue: RuntimeQueue
  private executor: PlaywrightExecutor
  private config: RuntimeConfig
  private deviceToken: string | null = null
  private runningCount = 0

  constructor(config: RuntimeConfig) {
    this.config = config
    this.app = express()
    this.queue = new RuntimeQueue(config.dbPath)
    this.executor = new PlaywrightExecutor(config)
    this.setupRoutes()
  }

  private setupRoutes(): void {
    this.app.use(express.json())

    this.app.get('/health', (_req: Request, res: Response) => {
      res.json({ status: 'ok', timestamp: new Date().toISOString() })
    })

    this.app.get('/ready', (_req: Request, res: Response) => {
      res.json({ ready: true })
    })

    this.app.get('/metrics', (_req: Request, res: Response) => {
      const queueStats = this.queue.getStats()
      const executorStats = this.executor.getStats()

      res.json({
        queued_count: queueStats.size,
        running_count: queueStats.running,
        successes_7d: executorStats.successes_7d,
        fails_7d: executorStats.fails_7d,
        last_run_at: executorStats.last_run_at,
        executor_status: executorStats.status,
      })
    })

    this.app.post('/enqueuePlan', async (req: Request, res: Response) => {
      try {
        const body = req.body as EnqueuePlanRequest
        if (!body.orgId || !body.subjectType || !body.subjectFingerprint || !body.plan) {
          return res.status(400).json({ error: 'Missing required fields' })
        }

        const item = this.queue.enqueue({
          orgId: body.orgId,
          subjectType: body.subjectType,
          subjectFingerprint: body.subjectFingerprint,
          plan: body.plan,
          executionEventId: body.executionEventId,
        })

        if (!item) {
          return res.status(429).json({
            error: 'Queue at capacity',
            reason: 'Too many queued plans; try again later',
          })
        }

        res.json({ queued: true, itemId: item?.id })
      } catch (error: any) {
        res.status(500).json({ error: error.message })
      }
    })

    this.app.post('/reportResult', async (req: Request, res: Response) => {
      try {
        const body = req.body as ReportResultRequest & { deviceToken: string }
        if (!this.deviceToken && !body.deviceToken) {
          return res.status(401).json({ error: 'Device token required' })
        }

        const token = body.deviceToken || this.deviceToken!
        const reportBody = {
          subjectType: body.subjectType,
          fingerprint: body.subjectFingerprint,
          state: body.state,
          proofHash: body.proofHash,
          executionEventId: body.executionEventId,
          manualLoginRequired: body.manualLoginRequired,
          source: 'runtime',
        }

        const reportRes = await fetch(`${this.config.baseUrl}/api/sidecar/report`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(reportBody),
        })

        if (!reportRes.ok) {
          return res.status(reportRes.status).json({ error: 'Report failed' })
        }

        res.json({ success: true })
      } catch (error: any) {
        res.status(500).json({ error: error.message })
      }
    })

    this.app.post('/setToken', (req: Request, res: Response) => {
      const { token } = req.body
      if (!token) {
        return res.status(400).json({ error: 'Token required' })
      }
      this.deviceToken = token
      res.json({ success: true })
    })
  }

  async start(): Promise<void> {
    await this.executor.init()
    this.app.listen(this.config.port, () => {
      console.log(`Runtime node listening on port ${this.config.port}`)
    })
  }

  async processQueue(): Promise<void> {
    if (this.runningCount >= MAX_CONCURRENT_PAGES) return
    const item = this.queue.dequeue()
    if (!item) return

    this.runningCount++
    try {
      const plan = JSON.parse(item.planJson) as any
      const result = await this.executor.execute(plan)

      if (result.success) {
        this.queue.complete(item.id, true)
        // Report result
        if (this.deviceToken) {
          await fetch(`${this.config.baseUrl}/api/sidecar/report`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${this.deviceToken}`,
            },
            body: JSON.stringify({
              subjectType: item.subjectType,
              fingerprint: item.subjectFingerprint,
              state: result.state || 'completed',
              proofHash: result.proofHash,
              executionEventId: item.executionEventId || undefined,
              source: 'runtime',
            }),
          }).catch(() => {})
        }
      } else {
        if (result.manualLoginRequired) {
          this.queue.complete(item.id, false, 'manual_login_required')
        } else if (item.attempts < item.maxAttempts) {
          const delay = Math.min(60 * Math.pow(2, item.attempts), 3600)
          this.queue.scheduleRetry(item.id, delay)
        } else {
          this.queue.complete(item.id, false, result.errorCode)
        }
      }
    } catch (error: any) {
      if (item.attempts < item.maxAttempts) {
        const delay = Math.min(60 * Math.pow(2, item.attempts), 3600)
        this.queue.scheduleRetry(item.id, delay)
      } else {
        this.queue.complete(item.id, false, error.message)
      }
    } finally {
      this.runningCount--
    }
  }

  async stop(): Promise<void> {
    await this.executor.close()
    this.queue.close()
  }
}
