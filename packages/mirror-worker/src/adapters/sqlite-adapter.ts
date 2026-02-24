/**
 * MIRROR WORKER — SQLite Adapter (Reference Implementation)
 */

import Database from 'better-sqlite3'
import { createHash } from 'crypto'
import type { OperationalState, LocalAdapter, Checkpoint } from '../types'

export interface SQLiteAdapterConfig {
  dbPath: string
}

export class SQLiteAdapter implements LocalAdapter {
  private db: Database.Database
  private config: SQLiteAdapterConfig

  constructor(config: SQLiteAdapterConfig) {
    this.config = config
    this.db = new Database(config.dbPath)
    this.initSchema()
  }

  private initSchema(): void {
    // Operational states table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS operational_states (
        subject_type TEXT NOT NULL,
        subject_fingerprint TEXT NOT NULL,
        state TEXT NOT NULL,
        finality TEXT NOT NULL,
        assumed BOOLEAN NOT NULL,
        reliance TEXT NOT NULL,
        authority_stage TEXT NOT NULL,
        canonical BOOLEAN NOT NULL,
        effective_at TEXT NOT NULL,
        execution_event_id TEXT,
        settlement_id TEXT,
        hash_proof TEXT,
        chain_proof TEXT,
        last_applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (subject_type, subject_fingerprint)
      )
    `)

    // Checkpoint table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS checkpoints (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        last_execution_event_id TEXT,
        last_seen_timestamp TEXT NOT NULL,
        last_applied_hash TEXT
      )
    `)

    // Contract enforcement table (for write protection)
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS contract_enforcement (
        subject_type TEXT NOT NULL,
        subject_fingerprint TEXT NOT NULL,
        finality TEXT NOT NULL,
        assumed BOOLEAN NOT NULL,
        authority_stage TEXT NOT NULL,
        write_protected BOOLEAN NOT NULL DEFAULT 0,
        execution_disabled BOOLEAN NOT NULL DEFAULT 0,
        automation_disabled BOOLEAN NOT NULL DEFAULT 0,
        PRIMARY KEY (subject_type, subject_fingerprint)
      )
    `)

    // State mutations log (for determinism verification)
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS state_mutations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        subject_type TEXT NOT NULL,
        subject_fingerprint TEXT NOT NULL,
        state TEXT NOT NULL,
        finality TEXT NOT NULL,
        applied_at TEXT NOT NULL,
        mutation_hash TEXT NOT NULL
      )
    `)

    // Indexes
    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_operational_states_effective_at 
      ON operational_states(effective_at DESC)
    `)

    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_contract_enforcement_write_protected 
      ON contract_enforcement(write_protected) WHERE write_protected = 1
    `)
  }

  async apply(state: OperationalState): Promise<void> {
    const subjectKey = `${state.subject.type}:${state.subject.fingerprint}`

    // Check idempotency: if same state already applied at same timestamp, skip
    const existing = this.db
      .prepare(
        `SELECT state, effective_at FROM operational_states 
         WHERE subject_type = ? AND subject_fingerprint = ?`
      )
      .get(state.subject.type, state.subject.fingerprint) as
      | { state: string; effective_at: string }
      | undefined

    if (
      existing &&
      existing.state === state.state &&
      existing.effective_at === state.effective_at
    ) {
      return // Already applied (idempotent)
    }

    // Enforce contract: check if write is allowed
    if (state.finality === 'irreversible') {
      const writeProtected = this.db
        .prepare(
          `SELECT write_protected FROM contract_enforcement 
           WHERE subject_type = ? AND subject_fingerprint = ?`
        )
        .get(state.subject.type, state.subject.fingerprint) as
        | { write_protected: number }
        | undefined

      if (writeProtected?.write_protected === 1) {
        throw new Error(
          `Write blocked: Subject ${subjectKey} has irreversible finality`
        )
      }
    }

    // Apply state
    const insertState = this.db.prepare(`
      INSERT OR REPLACE INTO operational_states (
        subject_type, subject_fingerprint, state, finality, assumed,
        reliance, authority_stage, canonical, effective_at,
        execution_event_id, settlement_id, hash_proof, chain_proof
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)

    insertState.run(
      state.subject.type,
      state.subject.fingerprint,
      state.state,
      state.finality,
      state.assumed ? 1 : 0,
      state.reliance,
      state.authority_stage,
      state.canonical ? 1 : 0,
      state.effective_at,
      state.proof.execution_event_id || null,
      state.proof.settlement_id || null,
      state.proof.hash_proof || null,
      JSON.stringify(state.proof.chain_proof || {})
    )

    // Update contract enforcement
    const insertContract = this.db.prepare(`
      INSERT OR REPLACE INTO contract_enforcement (
        subject_type, subject_fingerprint, finality, assumed,
        authority_stage, write_protected, execution_disabled, automation_disabled
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)

    insertContract.run(
      state.subject.type,
      state.subject.fingerprint,
      state.finality,
      state.assumed ? 1 : 0,
      state.authority_stage,
      state.finality === 'irreversible' ? 1 : 0,
      state.assumed ? 1 : 0,
      state.authority_stage === 'native' ? 1 : 0
    )

    // Log mutation for determinism verification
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

    const insertMutation = this.db.prepare(`
      INSERT INTO state_mutations (
        subject_type, subject_fingerprint, state, finality,
        applied_at, mutation_hash
      ) VALUES (?, ?, ?, ?, ?, ?)
    `)

    insertMutation.run(
      state.subject.type,
      state.subject.fingerprint,
      state.state,
      state.finality,
      state.effective_at,
      mutationHash
    )
  }

  async getCheckpoint(): Promise<Checkpoint> {
    const checkpoint = this.db
      .prepare('SELECT * FROM checkpoints WHERE id = 1')
      .get() as
      | {
          last_execution_event_id: string | null
          last_seen_timestamp: string
          last_applied_hash: string | null
        }
      | undefined

    if (!checkpoint) {
      return {
        last_execution_event_id: null,
        last_seen_timestamp: new Date(0).toISOString(),
        last_applied_hash: null,
      }
    }

    return {
      last_execution_event_id: checkpoint.last_execution_event_id,
      last_seen_timestamp: checkpoint.last_seen_timestamp,
      last_applied_hash: checkpoint.last_applied_hash,
    }
  }

  async setCheckpoint(checkpoint: Checkpoint): Promise<void> {
    const stateHash = await this.getStateHash()

    this.db
      .prepare(`
        INSERT OR REPLACE INTO checkpoints (
          id, last_execution_event_id, last_seen_timestamp, last_applied_hash
        ) VALUES (1, ?, ?, ?)
      `)
      .run(
        checkpoint.last_execution_event_id,
        checkpoint.last_seen_timestamp,
        stateHash
      )
  }

  async getStateHash(): Promise<string> {
    // Compute deterministic hash of all operational states
    const states = this.db
      .prepare(
        `SELECT subject_type, subject_fingerprint, state, finality, 
                effective_at, canonical 
         FROM operational_states 
         ORDER BY subject_type, subject_fingerprint, effective_at`
      )
      .all() as Array<{
      subject_type: string
      subject_fingerprint: string
      state: string
      finality: string
      effective_at: string
      canonical: number
    }>

    const hash = createHash('sha256')
    for (const state of states) {
      hash.update(
        JSON.stringify({
          subject: {
            type: state.subject_type,
            fingerprint: state.subject_fingerprint,
          },
          state: state.state,
          finality: state.finality,
          effective_at: state.effective_at,
          canonical: state.canonical === 1,
        })
      )
    }

    return hash.digest('hex')
  }

  async close(): Promise<void> {
    this.db.close()
  }
}
