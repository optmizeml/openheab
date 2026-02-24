/**
 * Runtime Node — Local Queue (SQLite)
 */

import Database from 'better-sqlite3'
import { createHash } from 'crypto'
import type { BrowserActionPlan } from '@/lib/sidecar/types'
import type { RuntimeQueueItem } from './types'

export class RuntimeQueue {
  private db: Database.Database

  constructor(dbPath: string) {
    this.db = new Database(dbPath)
    this.initSchema()
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS runtime_queue_items (
        id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
        org_id TEXT NOT NULL,
        subject_type TEXT NOT NULL,
        subject_fingerprint TEXT NOT NULL,
        plan_hash TEXT NOT NULL,
        plan_json TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'queued'
          CHECK (status IN ('queued', 'running', 'completed', 'failed', 'cancelled')),
        attempts INT NOT NULL DEFAULT 0,
        max_attempts INT NOT NULL DEFAULT 12,
        next_retry_at TEXT NULL,
        last_error_code TEXT NULL,
        execution_event_id TEXT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(org_id, plan_hash)
      )
    `)
    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_runtime_queue_status_retry
        ON runtime_queue_items(status, next_retry_at)
        WHERE status = 'queued' AND next_retry_at IS NOT NULL
    `)
  }

  /**
   * Generate deterministic plan hash from canonical plan JSON.
   */
  planHash(plan: BrowserActionPlan): string {
    const canonical = JSON.stringify(plan, Object.keys(plan).sort())
    return createHash('sha256').update(canonical).digest('hex').slice(0, 32)
  }

  /** Max queued plans before rejecting (backpressure). */
  static readonly MAX_QUEUED = 200

  /**
   * Count items in queued or running state.
   */
  queuedCount(): number {
    const row = this.db
      .prepare(
        `SELECT COUNT(*) as c FROM runtime_queue_items
         WHERE status IN ('queued', 'running')`
      )
      .get() as { c: number }
    return row?.c ?? 0
  }

  /**
   * Enqueue plan idempotently (same org + plan_hash => update existing).
   * Returns null if queue is at capacity (backpressure).
   */
  enqueue(params: {
    orgId: string
    subjectType: string
    subjectFingerprint: string
    plan: BrowserActionPlan
    executionEventId?: string
  }): RuntimeQueueItem | null {
    if (this.queuedCount() >= RuntimeQueue.MAX_QUEUED) {
      return null
    }
    const planHash = this.planHash(params.plan)
    const now = new Date().toISOString()

    const existing = this.db
      .prepare('SELECT * FROM runtime_queue_items WHERE org_id = ? AND plan_hash = ?')
      .get(params.orgId, planHash) as RuntimeQueueItem | undefined

    if (existing && existing.status === 'queued') {
      return existing
    }

    const id = existing?.id || `q_${Date.now()}_${Math.random().toString(36).slice(2)}`
    const stmt = this.db.prepare(`
      INSERT INTO runtime_queue_items (
        id, org_id, subject_type, subject_fingerprint, plan_hash, plan_json,
        status, execution_event_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'queued', ?, ?, ?)
      ON CONFLICT(org_id, plan_hash) DO UPDATE SET
        status = 'queued',
        attempts = 0,
        next_retry_at = NULL,
        last_error_code = NULL,
        execution_event_id = excluded.execution_event_id,
        updated_at = excluded.updated_at
    `)
    stmt.run(
      id,
      params.orgId,
      params.subjectType,
      params.subjectFingerprint,
      planHash,
      JSON.stringify(params.plan),
      params.executionEventId || null,
      now,
      now
    )

    return this.db
      .prepare('SELECT * FROM runtime_queue_items WHERE id = ?')
      .get(id) as RuntimeQueueItem
  }

  /**
   * Get next queued item.
   */
  dequeue(): RuntimeQueueItem | null {
    const now = new Date().toISOString()
    const item = this.db
      .prepare(
        `SELECT * FROM runtime_queue_items
         WHERE status = 'queued' AND (next_retry_at IS NULL OR next_retry_at <= ?)
         ORDER BY created_at ASC LIMIT 1`
      )
      .get(now) as RuntimeQueueItem | undefined

    if (!item) return null

    this.db
      .prepare('UPDATE runtime_queue_items SET status = ?, updated_at = ? WHERE id = ?')
      .run('running', now, item.id)

    return this.db
      .prepare('SELECT * FROM runtime_queue_items WHERE id = ?')
      .get(item.id) as RuntimeQueueItem
  }

  /**
   * Mark item as completed or failed.
   */
  complete(id: string, success: boolean, errorCode?: string): void {
    const now = new Date().toISOString()
    const status = success ? 'completed' : 'failed'
    const stmt = this.db.prepare(
      `UPDATE runtime_queue_items
       SET status = ?, last_error_code = ?, updated_at = ?
       WHERE id = ?`
    )
    stmt.run(status, errorCode || null, now, id)
  }

  /**
   * Schedule retry.
   */
  scheduleRetry(id: string, delaySeconds: number): void {
    const nextRetry = new Date(Date.now() + delaySeconds * 1000).toISOString()
    this.db
      .prepare(
        `UPDATE runtime_queue_items
         SET status = 'queued', attempts = attempts + 1, next_retry_at = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(nextRetry, new Date().toISOString(), id)
  }

  /**
   * Get queue statistics.
   */
  getStats(): { size: number; running: number } {
    const queued = this.db
      .prepare('SELECT COUNT(*) as c FROM runtime_queue_items WHERE status = ?')
      .get('queued') as { c: number }
    const running = this.db
      .prepare('SELECT COUNT(*) as c FROM runtime_queue_items WHERE status = ?')
      .get('running') as { c: number }
    return {
      size: queued?.c ?? 0,
      running: running?.c ?? 0,
    }
  }

  close(): void {
    this.db.close()
  }
}
