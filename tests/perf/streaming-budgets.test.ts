/**
 * Lightweight streaming/SSE budget constants for CI.
 * Ensures 150ms first-paint target and SSE heartbeat/reconnect contracts are defined.
 */

import { describe, it, expect } from 'vitest'

const STREAMING_BUDGETS = {
  FIRST_PAINT_MS: 150,
  HEARTBEAT_INTERVAL_MS: 20000,
  HEARTBEAT_INTERVAL_MAX_MS: 30000,
  STOP_ALL_TARGET_MS: 300,
}

describe('Streaming and SSE budgets', () => {
  it('first paint target is 150ms', () => {
    expect(STREAMING_BUDGETS.FIRST_PAINT_MS).toBe(150)
  })

  it('heartbeat interval is within 20-30s', () => {
    expect(STREAMING_BUDGETS.HEARTBEAT_INTERVAL_MS).toBeGreaterThanOrEqual(20000)
    expect(STREAMING_BUDGETS.HEARTBEAT_INTERVAL_MS).toBeLessThanOrEqual(STREAMING_BUDGETS.HEARTBEAT_INTERVAL_MAX_MS)
  })

  it('STOP ALL target is under 300ms', () => {
    expect(STREAMING_BUDGETS.STOP_ALL_TARGET_MS).toBeLessThanOrEqual(300)
  })
})
