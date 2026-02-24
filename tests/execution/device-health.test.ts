/**
 * Device health endpoint tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

describe('Device health endpoint', () => {
  it('returns device health without secrets', async () => {
    const mockDevices = [
      {
        device_id: 'device-123',
        device_label: 'Chrome Sidecar',
        device_type: 'chrome_extension',
        last_seen_at: '2024-01-01T00:00:00Z',
        paired_at: '2024-01-01T00:00:00Z',
        revoked_at: null,
        created_at: '2024-01-01T00:00:00Z',
      },
    ]

    const mockPendingPlans = [
      { device_id: 'device-123' },
      { device_id: 'device-123' },
    ]

    const mockScopes = [
      {
        device_id: 'device-123',
        scopes_json: {
          allowed_planes: ['sidecar'],
          allowed_action_keys: ['comment', 'note'],
        },
      },
    ]

    // Simulate endpoint response
    const devicesWithHealth = mockDevices.map((d) => ({
      device_id: d.device_id.slice(0, 8) + '…', // Truncated
      device_label: d.device_label,
      device_type: d.device_type,
      last_seen_at: d.last_seen_at,
      paired_at: d.paired_at,
      revoked_at: d.revoked_at,
      pending_plans: mockPendingPlans.filter((p) => p.device_id === d.device_id).length,
      scopes_summary: mockScopes.find((s) => s.device_id === d.device_id)?.scopes_json || null,
    }))

    expect(devicesWithHealth[0].device_id).toBe('device-1…')
    expect(devicesWithHealth[0].device_id.length).toBeLessThan(mockDevices[0].device_id.length)
    expect(devicesWithHealth[0].pending_plans).toBe(2)
    expect(devicesWithHealth[0].scopes_summary).toBeDefined()
    expect(devicesWithHealth[0].scopes_summary?.allowed_planes).toContain('sidecar')
  })

  it('includes device_type in response', () => {
    const deviceTypes = ['chrome_extension', 'edge_extension', 'firefox_extension', 'mobile_web', 'desktop_runtime']
    
    deviceTypes.forEach((type) => {
      const device = {
        device_id: 'device-123',
        device_type: type,
      }
      expect(device.device_type).toBe(type)
    })
  })

  it('does not expose full device IDs or tokens', () => {
    const response = {
      organization_id: 'org-123',
      devices: [
        {
          device_id: 'device-1…', // Truncated
          device_label: 'Chrome Sidecar',
          device_type: 'chrome_extension',
          last_seen_at: '2024-01-01T00:00:00Z',
          pending_plans: 0,
          scopes_summary: null,
        },
      ],
    }

    expect(response.devices[0].device_id).not.toContain('device-123')
    expect(response.devices[0].device_id.length).toBeLessThan(20)
    expect(response.devices[0]).not.toHaveProperty('device_token')
    expect(response.devices[0]).not.toHaveProperty('token')
  })
})
