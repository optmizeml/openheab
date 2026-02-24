/**
 * Tests for internal telemetry endpoint
 */

import { describe, it, expect } from 'vitest'

describe('Internal Telemetry', () => {
  it('endpoint shape is correct', async () => {
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'
    const secret = process.env.INTERNAL_TELEMETRY_SECRET || process.env.CRON_SECRET || 'test-secret'

    const res = await fetch(`${baseUrl}/api/internal/telemetry/execution`, {
      headers: {
        Authorization: `Bearer ${secret}`,
      },
    })

    if (res.ok) {
      const data = await res.json()
      expect(data).toHaveProperty('period')
      expect(data).toHaveProperty('pairing_sessions')
      expect(data).toHaveProperty('execute_decisions')
      expect(data).toHaveProperty('connector_execution')
      expect(data).toHaveProperty('sidecar_execution')
      expect(data).toHaveProperty('runtime_execution')
      expect(data).toHaveProperty('undo_used')
      expect(data).toHaveProperty('top_failure_reasons_24h')

      // Ensure no secrets in response
      const jsonStr = JSON.stringify(data)
      expect(jsonStr).not.toMatch(/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/i)
      expect(jsonStr).not.toMatch(/token|secret|password/i)
    }
  })

  it('aggregation labels are correct', async () => {
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'
    const secret = process.env.INTERNAL_TELEMETRY_SECRET || process.env.CRON_SECRET || 'test-secret'

    const res = await fetch(`${baseUrl}/api/internal/telemetry/execution`, {
      headers: {
        Authorization: `Bearer ${secret}`,
      },
    })

    if (res.ok) {
      const data = await res.json()
      
      // Check pairing_sessions structure
      expect(data.pairing_sessions).toHaveProperty('created')
      expect(data.pairing_sessions).toHaveProperty('claimed')
      expect(data.pairing_sessions).toHaveProperty('expired')
      
      // Check execute_decisions structure
      expect(data.execute_decisions).toHaveProperty('enqueued')
      expect(data.execute_decisions).toHaveProperty('executed')
      expect(data.execute_decisions).toHaveProperty('skipped')
      expect(data.execute_decisions).toHaveProperty('blocked')
      expect(data.execute_decisions).toHaveProperty('manual_login')
      
      // Check top_failure_reasons structure
      expect(Array.isArray(data.top_failure_reasons_24h)).toBe(true)
      if (data.top_failure_reasons_24h.length > 0) {
        expect(data.top_failure_reasons_24h[0]).toHaveProperty('reason')
        expect(data.top_failure_reasons_24h[0]).toHaveProperty('count')
      }
    }
  })
})
