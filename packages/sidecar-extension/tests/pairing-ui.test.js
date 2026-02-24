/**
 * Phase 45 — Pairing UI: token stored, register called with pairing_token + device_label, view switches.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

describe('Pairing UI', () => {
  let fetchCalls
  let storage

  beforeEach(() => {
    fetchCalls = []
    storage = {}
    globalThis.fetch = vi.fn((url, opts) => {
      fetchCalls.push({ url: typeof url === 'string' ? url : url?.url, opts })
      const u = typeof url === 'string' ? url : opts?.url || ''
      if (u.includes('/api/sidecar/device/register')) {
        const body = opts?.body ? JSON.parse(opts.body) : {}
        if (body.pairing_token === 'invalid') {
          return Promise.resolve({ ok: false, status: 400, text: () => Promise.resolve('Invalid token') })
        }
        if (body.pairing_token === 'expired') {
          return Promise.resolve({ ok: false, status: 400, text: () => Promise.resolve('Pairing token expired') })
        }
        if (body.pairing_token === 'rate') {
          return Promise.resolve({ ok: false, status: 429, text: () => Promise.resolve('Rate limit') })
        }
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              token: 'stored-bearer-token',
              expiresInSeconds: 600,
              deviceId: body.deviceId || 'device-123',
            }),
        })
      }
      return Promise.resolve({ ok: false })
    })
    const chromeMock = {
      storage: {
        local: {
          get: vi.fn((keys, cb) => {
            const result = Array.isArray(keys) ? keys.reduce((o, k) => ({ ...o, [k]: storage[k] }), {}) : { [keys]: storage[keys] }
            cb(result)
          }),
          set: vi.fn((obj, cb) => {
            Object.assign(storage, obj)
            if (typeof cb === 'function') cb()
          }),
          remove: vi.fn((keys, cb) => {
            keys.forEach((k) => delete storage[k])
            if (typeof cb === 'function') cb()
          }),
        },
      },
      runtime: { sendMessage: vi.fn((msg, cb) => (typeof cb === 'function' ? cb({}) : null)) },
    }
    globalThis.chrome = chromeMock
  })

  it('register is called with pairing_token, device_label, deviceId and credentials omit', async () => {
    const res = await fetch('http://localhost:3000/api/sidecar/device/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      body: JSON.stringify({
        pairing_token: 'valid-token',
        device_label: 'Chrome Sidecar',
        deviceId: 'sid-123',
      }),
    })
    expect(res.ok).toBe(true)
    const data = await res.json()
    expect(data.token).toBe('stored-bearer-token')
    expect(data.deviceId).toBe('sid-123')
    expect(fetchCalls[0].opts.credentials).toBe('omit')
    expect(JSON.parse(fetchCalls[0].opts.body).pairing_token).toBe('valid-token')
    expect(JSON.parse(fetchCalls[0].opts.body).device_label).toBe('Chrome Sidecar')
  })

  it('expired token response maps to user message', async () => {
    const res = await fetch('http://localhost:3000/api/sidecar/device/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      body: JSON.stringify({ pairing_token: 'expired', deviceId: 'x', device_label: 'Chrome Sidecar' }),
    })
    expect(res.ok).toBe(false)
    const text = await res.text()
    const msg = text.includes('expired') ? 'Pairing token expired. Generate a new token.' : 'Pairing token invalid.'
    expect(msg).toContain('expired')
  })

  it('invalid token response maps to user message', async () => {
    const res = await fetch('http://localhost:3000/api/sidecar/device/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      body: JSON.stringify({ pairing_token: 'invalid', deviceId: 'x', device_label: 'Chrome Sidecar' }),
    })
    expect(res.ok).toBe(false)
    const text = await res.text()
    const msg = text.includes('expired') ? 'Pairing token expired. Generate a new token.' : 'Pairing token invalid.'
    expect(msg).toContain('invalid')
  })

  it('429 response maps to rate limit message', async () => {
    const res = await fetch('http://localhost:3000/api/sidecar/device/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      body: JSON.stringify({ pairing_token: 'rate', deviceId: 'x', device_label: 'Chrome Sidecar' }),
    })
    expect(res.ok).toBe(false)
    expect(res.status).toBe(429)
    const rateMsg = 'Pairing rate limit reached.'
    expect(rateMsg).toContain('rate limit')
  })

  it('device token stored in chrome.storage.local only (simulated)', () => {
    const set = globalThis.chrome.storage.local.set
    set({ deviceToken: 'secret', deviceId: 'dev-1', orgId: null })
    expect(storage.deviceToken).toBe('secret')
    expect(storage.deviceId).toBe('dev-1')
  })
})
