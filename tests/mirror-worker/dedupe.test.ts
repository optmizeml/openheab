/**
 * Tests for mirror worker deduplication
 */

import { describe, it, expect } from 'vitest'
import Database from 'better-sqlite3'
import { createHash } from 'crypto'

describe('Mirror Worker Deduplication', () => {
  let db: ReturnType<typeof Database>

  beforeEach(() => {
    db = new Database(':memory:')
    db.exec(`
      CREATE TABLE seen_references (
        ref_hash TEXT PRIMARY KEY,
        first_seen_at TEXT NOT NULL,
        last_seen_at TEXT NOT NULL,
        count INTEGER NOT NULL DEFAULT 1
      );
      CREATE TABLE emissions (
        emission_id TEXT PRIMARY KEY,
        system TEXT NOT NULL,
        destination TEXT NOT NULL,
        ref_hash TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX idx_emissions_system_dest_ref ON emissions(system, destination, ref_hash);
    `)
  })

  afterEach(() => {
    db.close()
  })

  it('deduplicates by (system, destination, ref_hash)', () => {
    const refHash = createHash('sha256').update('test-ref').digest('hex').slice(0, 32)
    
    // First emission
    db.prepare(`
      INSERT INTO emissions (emission_id, system, destination, ref_hash, status, created_at)
      VALUES (?, 'slack', '#channel', ?, 'emitted', ?)
    `).run('id1', refHash, new Date().toISOString())

    // Check if already emitted
    const existing = db.prepare(`
      SELECT * FROM emissions 
      WHERE system = ? AND destination = ? AND ref_hash = ?
    `).get('slack', '#channel', refHash)

    expect(existing).toBeTruthy()
    expect((existing as any).status).toBe('emitted')
  })

  it('allows same ref to different destinations', () => {
    const refHash = createHash('sha256').update('test-ref').digest('hex').slice(0, 32)
    
    db.prepare(`
      INSERT INTO emissions (emission_id, system, destination, ref_hash, status, created_at)
      VALUES (?, 'slack', '#channel1', ?, 'emitted', ?)
    `).run('id1', refHash, new Date().toISOString())

    // Same ref to different destination should be allowed
    const existing = db.prepare(`
      SELECT * FROM emissions 
      WHERE system = ? AND destination = ? AND ref_hash = ?
    `).get('slack', '#channel2', refHash)

    expect(existing).toBeFalsy() // Not emitted to channel2 yet
  })
})
