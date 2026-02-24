/**
 * Stripe Webhook Safety Tests
 * 
 * Tests for Phase 1: Env + Boot Hardening
 * Ensures Stripe webhook gracefully degrades when secret is missing
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'

// Mock Stripe client to avoid requiring STRIPE_SECRET_KEY on import
vi.mock('@/lib/stripe/client', () => ({
  stripe: {
    webhooks: {
      constructEvent: vi.fn(),
    },
  },
}))

describe('Stripe Webhook Safety', () => {
  const originalEnv = process.env

  beforeEach(() => {
    process.env = { ...originalEnv }
    vi.resetModules()
  })

  it('should return 503 in dev when STRIPE_WEBHOOK_SECRET is missing', async () => {
    // Use Object.defineProperty to override NODE_ENV for test
    const originalNodeEnv = process.env.NODE_ENV
    Object.defineProperty(process.env, 'NODE_ENV', {
      value: 'development',
      writable: true,
      configurable: true,
    })
    // Set STRIPE_SECRET_KEY to avoid client initialization error
    process.env.STRIPE_SECRET_KEY = 'sk_test_fake_key'
    delete process.env.STRIPE_WEBHOOK_SECRET

    // Dynamically import to get fresh module state
    const { POST } = await import('@/app/api/stripe/webhook/route')
    
    const request = new Request('http://localhost:3000/api/stripe/webhook', {
      method: 'POST',
      body: JSON.stringify({ type: 'payment_intent.succeeded' }),
    })

    const response = await POST(request)
    expect(response.status).toBe(503)
    
    const body = await response.json()
    expect(body.error).toBe('Stripe webhook not configured')
    expect(body.message).toContain('STRIPE_WEBHOOK_SECRET is not set')
    expect(body.remediation).toBeDefined()
    
    // Restore original NODE_ENV
    Object.defineProperty(process.env, 'NODE_ENV', {
      value: originalNodeEnv,
      writable: true,
      configurable: true,
    })
  })

  it('should return 503 in production when STRIPE_WEBHOOK_SECRET is missing', async () => {
    // Use Object.defineProperty to override NODE_ENV for test
    const originalNodeEnv = process.env.NODE_ENV
    Object.defineProperty(process.env, 'NODE_ENV', {
      value: 'production',
      writable: true,
      configurable: true,
    })
    // Set STRIPE_SECRET_KEY to avoid client initialization error
    process.env.STRIPE_SECRET_KEY = 'sk_test_fake_key'
    delete process.env.STRIPE_WEBHOOK_SECRET

    // In production, the route should return 503 (not throw, since we moved check to runtime)
    const { POST } = await import('@/app/api/stripe/webhook/route')
    
    const request = new Request('http://localhost:3000/api/stripe/webhook', {
      method: 'POST',
      body: JSON.stringify({ type: 'payment_intent.succeeded' }),
    })

    const response = await POST(request)
    expect(response.status).toBe(503)
    
    const body = await response.json()
    expect(body.error).toContain('STRIPE_WEBHOOK_SECRET is required')
    
    // Restore original NODE_ENV
    Object.defineProperty(process.env, 'NODE_ENV', {
      value: originalNodeEnv,
      writable: true,
      configurable: true,
    })
  })

  it('should process webhook when STRIPE_WEBHOOK_SECRET is set', async () => {
    // Use Object.defineProperty to override NODE_ENV for test
    const originalNodeEnv = process.env.NODE_ENV
    Object.defineProperty(process.env, 'NODE_ENV', {
      value: 'development',
      writable: true,
      configurable: true,
    })
    // Set both Stripe keys
    process.env.STRIPE_SECRET_KEY = 'sk_test_fake_key'
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_secret'

    // Note: This test would need actual Stripe webhook signature to fully test
    // For now, we just verify it doesn't return 503
    const { POST } = await import('@/app/api/stripe/webhook/route')
    
    const request = new Request('http://localhost:3000/api/stripe/webhook', {
      method: 'POST',
      headers: {
        'stripe-signature': 'test-signature',
      },
      body: JSON.stringify({ type: 'payment_intent.succeeded' }),
    })

    // Should not return 503 (will return 400 for invalid signature, but that's expected)
    const response = await POST(request)
    expect(response.status).not.toBe(503)
    
    // Restore original NODE_ENV
    Object.defineProperty(process.env, 'NODE_ENV', {
      value: originalNodeEnv,
      writable: true,
      configurable: true,
    })
  })
})
