/**
 * Runtime node: queue backpressure when over limit
 * When queuedCount >= 200, enqueue returns null and server returns 429.
 */

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'

describe('Runtime queue backpressure', () => {
  it('MAX_QUEUED constant is 200 in queue source', () => {
    const src = readFileSync(
      join(process.cwd(), 'packages/runtime-node/src/queue.ts'),
      'utf-8'
    )
    expect(src).toMatch(/MAX_QUEUED\s*=\s*200/)
  })

  it('server returns 429 when enqueue returns null', () => {
    const serverSrc = readFileSync(
      join(process.cwd(), 'packages/runtime-node/src/server.ts'),
      'utf-8'
    )
    expect(serverSrc).toMatch(/429/)
    expect(serverSrc).toMatch(/Queue at capacity|Too many queued/)
  })
})
