/**
 * MIRROR WORKER — Types
 */

// OperationalState type (standalone package)
export interface OperationalState {
  subject: {
    type: string
    fingerprint: string
  }
  state: string
  finality: 'soft' | 'firm' | 'irreversible'
  assumed: boolean
  reliance: 'advisory' | 'safe_to_rely' | 'must_rely'
  authority_stage: 'advisory' | 'blocking' | 'native'
  effective_at: string
  proof: {
    execution_event_id?: string
    settlement_id?: string
    hash_proof?: string
    chain_proof?: Record<string, unknown>
  }
  canonical: boolean
}

export interface Checkpoint {
  last_execution_event_id: string | null
  last_seen_timestamp: string
  last_applied_hash: string | null
}

export interface LocalAdapter {
  /**
   * Apply OperationalState to local database.
   * Must be idempotent and deterministic.
   */
  apply(state: OperationalState): Promise<void>

  /**
   * Get last checkpoint (for replay resume).
   */
  getCheckpoint(): Promise<Checkpoint>

  /**
   * Set checkpoint (after successful application).
   */
  setCheckpoint(checkpoint: Checkpoint): Promise<void>

  /**
   * Get current state hash (for determinism verification).
   */
  getStateHash(): Promise<string>

  /**
   * Close adapter (cleanup).
   */
  close(): Promise<void>
}

export interface MirrorWorkerConfig {
  organizationId: string
  externalSystem: string
  executionosApiUrl: string
  adapter: LocalAdapter
  subjectTypes?: string[]
  finalityLevels?: string[]
  replayOnBoot?: boolean
  healthCheckPort?: number
}

export interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy'
  uptime: number
  eventsProcessed: number
  lastEventTimestamp: string | null
  replayInProgress: boolean
  errors: Array<{ timestamp: string; error: string }>
  lastIngestionTime: string | null
  lastEmitTime: string | null
}
