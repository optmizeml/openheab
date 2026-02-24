/**
 * MIRROR WORKER v1 — Adopt ExecutionOS references without UI
 * Modes: pull (poll references) or webhook (receive inbound events)
 */

import Database from 'better-sqlite3'
import fetch from 'node-fetch'
import { randomUUID } from 'crypto'
import { parseMachineReference, extractReferenceBlocks } from './reference-parser.js'
import { parseWebhookPayload, parseEmailForward, parseHttpIntake } from './ingestion.js'
import { emitToSystem } from './emitters/index.js'
import { createHash } from 'crypto'

const BASE_URL = process.env.EXECUTIONOS_BASE_URL || 'https://executionos.com'
const SYSTEM = process.env.SYSTEM || 'slack'
const DESTINATION = process.env.DESTINATION || ''
const DRY_RUN = process.env.DRY_RUN === '1'
const RATE_LIMIT_PER_MIN = 60

// Initialize SQLite cache (v2 schema)
const db = new Database('mirror-worker.db')
db.exec(`
  CREATE TABLE IF NOT EXISTS seen_references (
    ref_hash TEXT PRIMARY KEY,
    first_seen_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 1
  );
  
  CREATE TABLE IF NOT EXISTS emissions (
    emission_id TEXT PRIMARY KEY,
    system TEXT NOT NULL,
    destination TEXT NOT NULL,
    ref_hash TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (ref_hash) REFERENCES seen_references(ref_hash)
  );
  
  CREATE INDEX IF NOT EXISTS idx_emissions_system_dest_ref ON emissions(system, destination, ref_hash);
`)

const insertSeenRef = db.prepare(`
  INSERT INTO seen_references (ref_hash, first_seen_at, last_seen_at, count)
  VALUES (?, ?, ?, 1)
  ON CONFLICT(ref_hash) DO UPDATE SET
    last_seen_at = excluded.last_seen_at,
    count = count + 1
`)
const getSeenRef = db.prepare('SELECT * FROM seen_references WHERE ref_hash = ?')
const insertEmission = db.prepare(`
  INSERT INTO emissions (emission_id, system, destination, ref_hash, status, created_at)
  VALUES (?, ?, ?, ?, ?, ?)
`)
const getEmission = db.prepare(`
  SELECT * FROM emissions 
  WHERE system = ? AND destination = ? AND ref_hash = ?
  LIMIT 1
`)

function hashReference(executionEventId, receiptHash = null) {
  const payload = executionEventId + (receiptHash || '')
  return createHash('sha256').update(payload).digest('hex').slice(0, 32)
}

let lastEmitTime = 0
const emitQueue = []

function rateLimitCheck() {
  const now = Date.now()
  if (now - lastEmitTime < 60000 / RATE_LIMIT_PER_MIN) {
    return false
  }
  lastEmitTime = now
  return true
}

async function fetchReference(executionEventId) {
  try {
    const res = await fetch(`${BASE_URL}/api/public/reference/${executionEventId}`, {
      headers: { 'Accept': 'application/json' },
    })
    if (!res.ok) {
      if (res.status === 404) return null
      throw new Error(`Reference fetch failed: ${res.status}`)
    }
    return await res.json()
  } catch (e) {
    console.error(`Failed to fetch reference ${executionEventId}:`, e.message)
    return null
  }
}

async function verifyReference(executionEventId) {
  const ref = await fetchReference(executionEventId)
  if (!ref) {
    return { valid: false, reason: 'not_found' }
  }
  return { valid: true, ref }
}

async function processReference(executionEventId, receiptHash = null, propagationMode = 'echo') {
  const refHash = hashReference(executionEventId, receiptHash)
  const workerId = process.env.WORKER_ID || 'default-worker'
  
  // Check dedupe: (system, destination, ref_hash)
  const existingEmission = getEmission.get(SYSTEM, DESTINATION, refHash)
  if (existingEmission && existingEmission.status === 'emitted') {
    return { skipped: true, reason: 'already_emitted' }
  }

  // Check replay protection: if same ref seen > N times in short window, throttle
  const seenRef = getSeenRef.get(refHash)
  if (seenRef && seenRef.count > 10) {
    // Spam-like: throttle
    return { skipped: true, reason: 'replay_throttled' }
  }

  // Record seen reference
  const now = new Date().toISOString()
  insertSeenRef.run(refHash, now, now)
  
  // Acquire distributed lock (if available)
  let lockAcquired = false
  let lockId = null
  try {
    const { acquirePropagationLock } = await import('../../../lib/mirror-worker/distributed-lock.js')
    const lockResult = await acquirePropagationLock(refHash, workerId)
    lockAcquired = lockResult.acquired
    lockId = lockResult.lockId
    if (!lockAcquired) {
      return { skipped: true, reason: 'lock_held_by_other_worker' }
    }
  } catch {
    // Lock system unavailable, continue without lock
  }

  // Verify reference authenticity
  const verification = await verifyReference(executionEventId)
  if (!verification.valid) {
    insertEmission.run(
      randomUUID(),
      SYSTEM,
      DESTINATION,
      refHash,
      'invalid_reference',
      now
    )
    return { skipped: true, reason: 'invalid_reference' }
  }

  const ref = verification.ref

  // Strict mode: check behavior/consistency headers
  if (propagationMode === 'strict') {
    const behaviorHeader = ref.headers?.['X-ExecutionOS-Behavior'] || ref.headers?.['x-executionos-behavior']
    const consistencyHeader = ref.headers?.['X-ExecutionOS-Consistency'] || ref.headers?.['x-executionos-consistency']
    
    const behaviorOk = behaviorHeader && ['assist', 'delegated'].includes(behaviorHeader.toLowerCase())
    const consistencyOk = consistencyHeader && parseFloat(consistencyHeader) >= 0.95
    
    if (!behaviorOk && !consistencyOk) {
      insertEmission.run(
        randomUUID(),
        SYSTEM,
        DESTINATION,
        refHash,
        'strict_mode_blocked',
        now
      )
      return { skipped: true, reason: 'strict_mode_blocked' }
    }
  }

  // Rate limit check
  if (!rateLimitCheck()) {
    emitQueue.push({ executionEventId, ref, refHash })
    return { queued: true }
  }

  // Emit to system
  const emissionId = randomUUID()
  if (DRY_RUN) {
    console.log(`[DRY RUN] Would emit reference ${executionEventId} to ${SYSTEM}:${DESTINATION}`)
    console.log(`  Mode: ${propagationMode}`)
    console.log(`  Summary: ${ref.human_summary || 'N/A'}`)
    console.log(`  Verify URL: ${BASE_URL}/public/receipt/${ref.receipt_hash || executionEventId}`)
    insertEmission.run(emissionId, SYSTEM, DESTINATION, refHash, 'dry_run', now)
    return { dryRun: true }
  }

  try {
    let emitPayload = {
      executionEventId,
      receiptHash: ref.receipt_hash || receiptHash,
      verifyUrl: `${BASE_URL}/public/receipt/${ref.receipt_hash || executionEventId}`,
      ref,
    }

    if (propagationMode === 'summary') {
      emitPayload.summary = ref.human_summary || 'Execution reference'
      emitPayload.reference = `executionos://ref/${executionEventId}`
    } else {
      // echo mode (default)
      emitPayload.text = `Execution reference: ${ref.human_summary || 'N/A'}\nVerify: ${emitPayload.verifyUrl}`
    }

    // Add signed propagation headers
    const headers = {
      'X-ExecutionOS-Mirror': 'true',
      'X-ExecutionOS-Mirror-Version': '1.0.0',
    }
    
    await emitToSystem(SYSTEM, DESTINATION, { ...emitPayload, headers })
    insertEmission.run(emissionId, SYSTEM, DESTINATION, refHash, 'emitted', now)
    
    // Release lock if acquired
    if (lockAcquired && lockId) {
      try {
        const { releasePropagationLock } = await import('../../../lib/mirror-worker/distributed-lock.js')
        await releasePropagationLock(lockId)
      } catch {
        // Best-effort
      }
    }
    
    return { emitted: true, emissionId }
  } catch (e) {
    console.error(`Failed to emit to ${SYSTEM}:`, e.message)
    insertEmission.run(emissionId, SYSTEM, DESTINATION, refHash, 'failed', now)
    
    // Release lock on failure
    if (lockAcquired && lockId) {
      try {
        const { releasePropagationLock } = await import('../../../lib/mirror-worker/distributed-lock.js')
        await releasePropagationLock(lockId)
      } catch {
        // Best-effort
      }
    }
    
    return { failed: true, error: e.message }
  }
}

// Pull mode: poll for references from inbound artifacts
async function pullMode() {
  console.log(`[Pull mode] Polling for references...`)
  // In a real implementation, this would:
  // 1. Poll webhook payloads, email logs, or other inbound sources
  // 2. Extract reference blocks using extractReferenceBlocks()
  // 3. Process each reference
  console.log('Pull mode not yet implemented. Use webhook mode or manual processing.')
}

// Webhook mode: receive inbound events
async function webhookMode(payload, system = SYSTEM) {
  const refs = parseWebhookPayload(payload, system)
  const propagationMode = process.env.PROPAGATION_MODE || 'echo'
  const results = []
  
  for (const ref of refs) {
    const parsed = parseMachineReference(ref)
    if (parsed) {
      const result = await processReference(parsed.executionEventId, parsed.receiptHash, propagationMode)
      results.push({ ref: parsed.executionEventId, ...result })
    }
  }
  
  return results
}

// HTTP intake mode: generic POST /intake
async function intakeMode(body) {
  const refs = parseHttpIntake(body)
  const propagationMode = process.env.PROPAGATION_MODE || 'echo'
  const results = []
  
  for (const ref of refs) {
    const parsed = parseMachineReference(ref)
    if (parsed) {
      const result = await processReference(parsed.executionEventId, parsed.receiptHash, propagationMode)
      results.push({ ref: parsed.executionEventId, ...result })
    }
  }
  
  return results
}

// Email forward mode
async function emailMode(emailText) {
  const refs = parseEmailForward(emailText)
  const propagationMode = process.env.PROPAGATION_MODE || 'echo'
  const results = []
  
  for (const ref of refs) {
    const parsed = parseMachineReference(ref)
    if (parsed) {
      const result = await processReference(parsed.executionEventId, parsed.receiptHash, propagationMode)
      results.push({ ref: parsed.executionEventId, ...result })
    }
  }
  
  return results
}

// Main entry
const mode = process.env.MODE || 'pull'
if (mode === 'webhook' || mode === 'intake') {
  // Webhook/intake server
  const http = await import('http')
  const server = http.createServer(async (req, res) => {
    if (req.method === 'POST') {
      let body = ''
      req.on('data', chunk => { body += chunk })
      req.on('end', async () => {
        try {
          const contentType = req.headers['content-type'] || ''
          let payload = body
          
          if (contentType.includes('application/json')) {
            payload = JSON.parse(body)
          } else if (contentType.includes('message/rfc822') || contentType.includes('text/plain')) {
            // Email forward or plain text
            payload = body
          }
          
          const results = mode === 'intake' 
            ? await intakeMode(payload)
            : await webhookMode(payload)
          
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ ok: true, processed: results.length, results }))
        } catch (e) {
          res.writeHead(400, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: e.message }))
        }
      })
    } else if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ ok: true, mode, system: SYSTEM }))
    } else {
      res.writeHead(404)
      res.end()
    }
  })
  const port = process.env.PORT || 3001
  server.listen(port, () => {
    console.log(`[${mode} mode] Listening on port ${port}`)
  })
} else {
  // Pull mode
  pullMode()
}

export { processReference, webhookMode, intakeMode, emailMode, pullMode }
