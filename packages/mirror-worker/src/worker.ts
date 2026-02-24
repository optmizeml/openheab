/**
 * MIRROR WORKER — Main Worker Implementation
 */

import EventSource from 'eventsource'
import type { OperationalState, MirrorWorkerConfig, HealthStatus, Checkpoint } from './types'
import type { LocalAdapter } from './types'

export class MirrorWorker {
  private config: MirrorWorkerConfig
  private adapter: LocalAdapter
  private eventSource: EventSource | null = null
  private startTime: Date
  private eventsProcessed: number = 0
  private lastEventTimestamp: string | null = null
  private errors: Array<{ timestamp: string; error: string }> = []
  private replayInProgress: boolean = false
  private isRunning: boolean = false

  constructor(config: MirrorWorkerConfig) {
    this.config = config
    this.adapter = config.adapter
    this.startTime = new Date()
  }

  async start(): Promise<void> {
    if (this.isRunning) {
      throw new Error('Worker is already running')
    }

    this.isRunning = true

    // Replay on boot if enabled
    if (this.config.replayOnBoot !== false) {
      await this.replayFromCheckpoint()
    }

    // Start SSE subscription
    await this.startSubscription()

    console.log('[MirrorWorker] Started successfully')
  }

  async stop(): Promise<void> {
    this.isRunning = false

    if (this.eventSource) {
      this.eventSource.close()
      this.eventSource = null
    }

    await this.adapter.close()
    console.log('[MirrorWorker] Stopped')
  }

  private async replayFromCheckpoint(): Promise<void> {
    this.replayInProgress = true
    console.log('[MirrorWorker] Starting replay from checkpoint...')

    try {
      const checkpoint = await this.adapter.getCheckpoint()
      const fromTimestamp = checkpoint.last_seen_timestamp

      const url = new URL(`${this.config.executionosApiUrl}/api/state/replay`)
      url.searchParams.set('organization_id', this.config.organizationId)
      url.searchParams.set('from', fromTimestamp)
      if (this.config.subjectTypes && this.config.subjectTypes.length > 0) {
        url.searchParams.set('subject_types', this.config.subjectTypes.join(','))
      }

      const response = await fetch(url.toString(), {
        headers: {
          'Authorization': `Bearer ${process.env.EXECUTIONOS_API_KEY || ''}`,
        },
      })

      if (!response.ok) {
        throw new Error(`Replay failed: ${response.statusText}`)
      }

      const data = await response.json()
      const states: OperationalState[] = data.states || []

      console.log(`[MirrorWorker] Replaying ${states.length} states...`)

      let lastEventId: string | null = null
      let lastTimestamp: string = fromTimestamp

      for (const state of states) {
        try {
          // Enforce contract before applying
          await this.enforceContract(state)

          await this.adapter.apply(state)
          this.eventsProcessed++

          // Track last event ID and timestamp
          if (state.proof.execution_event_id) {
            lastEventId = state.proof.execution_event_id
          }
          if (state.effective_at > lastTimestamp) {
            lastTimestamp = state.effective_at
          }
        } catch (e) {
          const error = e as Error
          this.recordError(`Replay error: ${error.message}`)
          console.error(`[MirrorWorker] Replay error:`, error)
        }
      }

      // Update checkpoint
      await this.adapter.setCheckpoint({
        last_execution_event_id: lastEventId || checkpoint.last_execution_event_id,
        last_seen_timestamp: lastTimestamp,
        last_applied_hash: await this.adapter.getStateHash(),
      })

      console.log(`[MirrorWorker] Replay complete. Processed ${states.length} states.`)
    } catch (e) {
      const error = e as Error
      this.recordError(`Replay failed: ${error.message}`)
      throw error
    } finally {
      this.replayInProgress = false
    }
  }

  private async startSubscription(): Promise<void> {
    const url = new URL(`${this.config.executionosApiUrl}/api/state/subscribe`)
    url.searchParams.set('organization_id', this.config.organizationId)
    url.searchParams.set('external_system', this.config.externalSystem)
    if (this.config.subjectTypes && this.config.subjectTypes.length > 0) {
      url.searchParams.set('subject_types', this.config.subjectTypes.join(','))
    }
    if (this.config.finalityLevels && this.config.finalityLevels.length > 0) {
      url.searchParams.set('finality_levels', this.config.finalityLevels.join(','))
    }

    this.eventSource = new EventSource(url.toString(), {
      headers: {
        'Authorization': `Bearer ${process.env.EXECUTIONOS_API_KEY || ''}`,
      },
    })

    this.eventSource.onmessage = async (event) => {
      try {
        const data = JSON.parse(event.data)
        if (data.type === 'state_change' && data.state) {
          await this.handleStateChange(data.state as OperationalState)
        }
      } catch (e) {
        const error = e as Error
        this.recordError(`Event processing error: ${error.message}`)
        console.error('[MirrorWorker] Event processing error:', error)
      }
    }

    this.eventSource.onerror = (error) => {
      this.recordError(`SSE connection error: ${error}`)
      console.error('[MirrorWorker] SSE error:', error)
      // Reconnect after delay
      setTimeout(() => {
        if (this.isRunning) {
          this.startSubscription()
        }
      }, 5000)
    }

    console.log('[MirrorWorker] SSE subscription started')
  }

  private async handleStateChange(state: OperationalState): Promise<void> {
    try {
      // Enforce contract before applying
      await this.enforceContract(state)

      // Apply state
      await this.adapter.apply(state)
      this.eventsProcessed++
      this.lastEventTimestamp = state.effective_at

      // Update checkpoint
      const checkpoint: Checkpoint = {
        last_execution_event_id: state.proof.execution_event_id || null,
        last_seen_timestamp: state.effective_at,
        last_applied_hash: await this.adapter.getStateHash(),
      }
      await this.adapter.setCheckpoint(checkpoint)

      console.log(
        `[MirrorWorker] Applied state: ${state.subject.type}:${state.subject.fingerprint} = ${state.state}`
      )
    } catch (e) {
      const error = e as Error
      this.recordError(`State application error: ${error.message}`)
      throw error
    }
  }

  private async enforceContract(state: OperationalState): Promise<void> {
    // Contract enforcement is handled by adapter, but we log violations here
    if (state.finality === 'irreversible') {
      console.log(
        `[MirrorWorker] Contract: ${state.subject.type}:${state.subject.fingerprint} is irreversible (write-protected)`
      )
    }

    if (state.assumed) {
      console.log(
        `[MirrorWorker] Contract: ${state.subject.type}:${state.subject.fingerprint} is assumed (skip local execution)`
      )
    }

    if (state.authority_stage === 'native') {
      console.log(
        `[MirrorWorker] Contract: ${state.subject.type}:${state.subject.fingerprint} is native (disable local automation)`
      )
    }

    if (state.state === 'conflict') {
      console.warn(
        `[MirrorWorker] Contract: ${state.subject.type}:${state.subject.fingerprint} has conflict (halt operations)`
      )
    }
  }

  private recordError(error: string): void {
    this.errors.push({
      timestamp: new Date().toISOString(),
      error,
    })

    // Keep only last 100 errors
    if (this.errors.length > 100) {
      this.errors = this.errors.slice(-100)
    }
  }

  getHealth(): HealthStatus {
    const uptime = Math.floor((Date.now() - this.startTime.getTime()) / 1000)

    return {
      status: this.errors.length > 10 ? 'degraded' : 'healthy',
      uptime,
      eventsProcessed: this.eventsProcessed,
      lastEventTimestamp: this.lastEventTimestamp,
      replayInProgress: this.replayInProgress,
      errors: this.errors.slice(-10), // Last 10 errors
      lastIngestionTime: this.lastEventTimestamp || null,
      lastEmitTime: null, // Not tracked in current implementation
    }
  }
}
