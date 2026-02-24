/**
 * MIRROR WORKER — Postgres Adapter (Skeleton)
 */

import { Pool } from 'pg'
import { createHash } from 'crypto'
import type { OperationalState, LocalAdapter, Checkpoint } from '../types'

export interface PostgresAdapterConfig {
  connectionString: string
  schema?: string
}

export class PostgresAdapter implements LocalAdapter {
  private pool: Pool
  private config: PostgresAdapterConfig
  private schema: string

  constructor(config: PostgresAdapterConfig) {
    this.config = config
    this.schema = config.schema || 'public'
    this.pool = new Pool({
      connectionString: config.connectionString,
    })
    this.initSchema()
  }

  private async initSchema(): Promise<void> {
    const client = await this.pool.connect()
    try {
      // Operational states table
      await client.query(`
        CREATE TABLE IF NOT EXISTS ${this.schema}.operational_states (
          subject_type TEXT NOT NULL,
          subject_fingerprint TEXT NOT NULL,
          state TEXT NOT NULL,
          finality TEXT NOT NULL,
          assumed BOOLEAN NOT NULL DEFAULT false,
          reliance TEXT NOT NULL,
          authority_stage TEXT NOT NULL,
          canonical BOOLEAN NOT NULL DEFAULT false,
          effective_at TIMESTAMPTZ NOT NULL,
          execution_event_id TEXT,
          settlement_id TEXT,
          hash_proof TEXT,
          chain_proof JSONB DEFAULT '{}',
          last_applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (subject_type, subject_fingerprint)
        )
      `)

      // Checkpoint table
      await client.query(`
        CREATE TABLE IF NOT EXISTS ${this.schema}.checkpoints (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          last_execution_event_id TEXT,
          last_seen_timestamp TIMESTAMPTZ NOT NULL,
          last_applied_hash TEXT
        )
      `)

      // Contract enforcement table
      await client.query(`
        CREATE TABLE IF NOT EXISTS ${this.schema}.contract_enforcement (
          subject_type TEXT NOT NULL,
          subject_fingerprint TEXT NOT NULL,
          finality TEXT NOT NULL,
          assumed BOOLEAN NOT NULL DEFAULT false,
          authority_stage TEXT NOT NULL,
          write_protected BOOLEAN NOT NULL DEFAULT false,
          execution_disabled BOOLEAN NOT NULL DEFAULT false,
          automation_disabled BOOLEAN NOT NULL DEFAULT false,
          PRIMARY KEY (subject_type, subject_fingerprint)
        )
      `)

      // State mutations log
      await client.query(`
        CREATE TABLE IF NOT EXISTS ${this.schema}.state_mutations (
          id SERIAL PRIMARY KEY,
          subject_type TEXT NOT NULL,
          subject_fingerprint TEXT NOT NULL,
          state TEXT NOT NULL,
          finality TEXT NOT NULL,
          applied_at TIMESTAMPTZ NOT NULL,
          mutation_hash TEXT NOT NULL
        )
      `)

      // Indexes
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_operational_states_effective_at 
        ON ${this.schema}.operational_states(effective_at DESC)
      `)

      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_contract_enforcement_write_protected 
        ON ${this.schema}.contract_enforcement(write_protected) 
        WHERE write_protected = true
      `)
    } finally {
      client.release()
    }
  }

  async apply(state: OperationalState): Promise<void> {
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')

      // Check idempotency
      const existing = await client.query(
        `SELECT state, effective_at FROM ${this.schema}.operational_states 
         WHERE subject_type = $1 AND subject_fingerprint = $2`,
        [state.subject.type, state.subject.fingerprint]
      )

      if (
        existing.rows.length > 0 &&
        existing.rows[0].state === state.state &&
        existing.rows[0].effective_at.toISOString() === state.effective_at
      ) {
        await client.query('ROLLBACK')
        return // Already applied (idempotent)
      }

      // Enforce contract: check if write is allowed
      if (state.finality === 'irreversible') {
        const writeProtected = await client.query(
          `SELECT write_protected FROM ${this.schema}.contract_enforcement 
           WHERE subject_type = $1 AND subject_fingerprint = $2`,
          [state.subject.type, state.subject.fingerprint]
        )

        if (writeProtected.rows.length > 0 && writeProtected.rows[0].write_protected) {
          await client.query('ROLLBACK')
          throw new Error(
            `Write blocked: Subject ${state.subject.type}:${state.subject.fingerprint} has irreversible finality`
          )
        }
      }

      // Apply state
      await client.query(
        `INSERT INTO ${this.schema}.operational_states (
          subject_type, subject_fingerprint, state, finality, assumed,
          reliance, authority_stage, canonical, effective_at,
          execution_event_id, settlement_id, hash_proof, chain_proof
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        ON CONFLICT (subject_type, subject_fingerprint) 
        DO UPDATE SET
          state = EXCLUDED.state,
          finality = EXCLUDED.finality,
          assumed = EXCLUDED.assumed,
          reliance = EXCLUDED.reliance,
          authority_stage = EXCLUDED.authority_stage,
          canonical = EXCLUDED.canonical,
          effective_at = EXCLUDED.effective_at,
          execution_event_id = EXCLUDED.execution_event_id,
          settlement_id = EXCLUDED.settlement_id,
          hash_proof = EXCLUDED.hash_proof,
          chain_proof = EXCLUDED.chain_proof,
          last_applied_at = NOW()`,
        [
          state.subject.type,
          state.subject.fingerprint,
          state.state,
          state.finality,
          state.assumed,
          state.reliance,
          state.authority_stage,
          state.canonical,
          state.effective_at,
          state.proof.execution_event_id || null,
          state.proof.settlement_id || null,
          state.proof.hash_proof || null,
          JSON.stringify(state.proof.chain_proof || {}),
        ]
      )

      // Update contract enforcement
      await client.query(
        `INSERT INTO ${this.schema}.contract_enforcement (
          subject_type, subject_fingerprint, finality, assumed,
          authority_stage, write_protected, execution_disabled, automation_disabled
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (subject_type, subject_fingerprint) 
        DO UPDATE SET
          finality = EXCLUDED.finality,
          assumed = EXCLUDED.assumed,
          authority_stage = EXCLUDED.authority_stage,
          write_protected = EXCLUDED.write_protected,
          execution_disabled = EXCLUDED.execution_disabled,
          automation_disabled = EXCLUDED.automation_disabled`,
        [
          state.subject.type,
          state.subject.fingerprint,
          state.finality,
          state.assumed,
          state.authority_stage,
          state.finality === 'irreversible',
          state.assumed,
          state.authority_stage === 'native',
        ]
      )

      // Log mutation
      const mutationHash = createHash('sha256')
        .update(
          JSON.stringify({
            subject: state.subject,
            state: state.state,
            finality: state.finality,
            effective_at: state.effective_at,
          })
        )
        .digest('hex')

      await client.query(
        `INSERT INTO ${this.schema}.state_mutations (
          subject_type, subject_fingerprint, state, finality,
          applied_at, mutation_hash
        ) VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          state.subject.type,
          state.subject.fingerprint,
          state.state,
          state.finality,
          state.effective_at,
          mutationHash,
        ]
      )

      await client.query('COMMIT')
    } catch (e) {
      await client.query('ROLLBACK')
      throw e
    } finally {
      client.release()
    }
  }

  async getCheckpoint(): Promise<Checkpoint> {
    const client = await this.pool.connect()
    try {
      const result = await client.query(
        `SELECT * FROM ${this.schema}.checkpoints WHERE id = 1`
      )

      if (result.rows.length === 0) {
        return {
          last_execution_event_id: null,
          last_seen_timestamp: new Date(0).toISOString(),
          last_applied_hash: null,
        }
      }

      const row = result.rows[0]
      return {
        last_execution_event_id: row.last_execution_event_id,
        last_seen_timestamp: row.last_seen_timestamp.toISOString(),
        last_applied_hash: row.last_applied_hash,
      }
    } finally {
      client.release()
    }
  }

  async setCheckpoint(checkpoint: Checkpoint): Promise<void> {
    const client = await this.pool.connect()
    try {
      const stateHash = await this.getStateHash()

      await client.query(
        `INSERT INTO ${this.schema}.checkpoints (
          id, last_execution_event_id, last_seen_timestamp, last_applied_hash
        ) VALUES (1, $1, $2, $3)
        ON CONFLICT (id) 
        DO UPDATE SET
          last_execution_event_id = EXCLUDED.last_execution_event_id,
          last_seen_timestamp = EXCLUDED.last_seen_timestamp,
          last_applied_hash = EXCLUDED.last_applied_hash`,
        [
          checkpoint.last_execution_event_id,
          checkpoint.last_seen_timestamp,
          stateHash,
        ]
      )
    } finally {
      client.release()
    }
  }

  async getStateHash(): Promise<string> {
    const client = await this.pool.connect()
    try {
      const result = await client.query(
        `SELECT subject_type, subject_fingerprint, state, finality, 
                effective_at, canonical 
         FROM ${this.schema}.operational_states 
         ORDER BY subject_type, subject_fingerprint, effective_at`
      )

      const hash = createHash('sha256')
      for (const row of result.rows) {
        hash.update(
          JSON.stringify({
            subject: {
              type: row.subject_type,
              fingerprint: row.subject_fingerprint,
            },
            state: row.state,
            finality: row.finality,
            effective_at: row.effective_at.toISOString(),
            canonical: row.canonical,
          })
        )
      }

      return hash.digest('hex')
    } finally {
      client.release()
    }
  }

  async close(): Promise<void> {
    await this.pool.end()
  }
}
