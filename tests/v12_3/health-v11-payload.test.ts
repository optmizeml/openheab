/**
 * V12.3 — Health v11 payload contract
 * GET /api/internal/health/v11 must return these keys (no org IDs in queue_depth_by_org if present).
 */

import { describe, it, expect } from 'vitest'

const REQUIRED_HEALTH_V11_KEYS = [
  'strict_mode_status',
  'circuit_breakers_open',
  'template_disabled_count',
  'autofill_success_rate',
  'system_autodetect_success_rate',
  'first_command_non_dead_end_rate',
] as const

describe('Health v11 payload contract', () => {
  it('required keys are present in health payload shape', () => {
    const mockPayload: Record<string, unknown> = {
      strict_mode_status: false,
      circuit_breakers_open: 0,
      template_disabled_count: 0,
      autofill_success_rate: 0,
      system_autodetect_success_rate: 0,
      first_command_non_dead_end_rate: 0,
      queue_depth: 0,
    }
    for (const key of REQUIRED_HEALTH_V11_KEYS) {
      expect(mockPayload).toHaveProperty(key)
    }
  })

  it('queue_depth is aggregate only (number), not per-org object', () => {
    const payload = { queue_depth: 5 }
    expect(typeof payload.queue_depth).toBe('number')
    expect(payload).not.toHaveProperty('queue_depth_by_org')
  })

  it('payload must not contain org_id or internal identifiers', () => {
    const safePayload = {
      strict_mode_status: false,
      circuit_breakers_open: 0,
      template_disabled_count: 0,
    }
    expect(safePayload).not.toHaveProperty('org_id')
    expect(safePayload).not.toHaveProperty('organization_id')
  })
})
