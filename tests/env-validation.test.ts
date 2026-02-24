/**
 * Environment Validation Tests
 * 
 * Tests for Phase 1: Env + Boot Hardening
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'

describe('Environment Validation', () => {
  const originalEnv = process.env

  beforeEach(() => {
    // Reset env for each test
    process.env = { ...originalEnv }
    // Clear module cache to reset validation state
    vi.resetModules()
  })

  // Helper to get fresh module instance
  async function getEnvModule() {
    return await import('@/lib/env')
  }

  it('should validate when all required vars are set', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key'
    process.env.OPENAI_API_KEY = 'sk-test-key'

    const { validateEnv } = await getEnvModule()
    const result = validateEnv()
    expect(result.valid).toBe(true)
    expect(result.missing).toEqual([])
    expect(result.errors).toEqual([])
  })

  it('should fail when required vars are missing', async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
    delete process.env.OPENAI_API_KEY

    const { validateEnv } = await getEnvModule()
    const result = validateEnv()
    expect(result.valid).toBe(false)
    expect(result.missing.length).toBeGreaterThan(0)
    expect(result.missing).toContain('NEXT_PUBLIC_SUPABASE_URL')
    expect(result.missing).toContain('OPENAI_API_KEY')
  })

  it('should provide friendly error messages', async () => {
    delete process.env.OPENAI_API_KEY

    const { validateEnv } = await getEnvModule()
    const result = validateEnv()
    expect(result.valid).toBe(false)
    expect(result.errors.length).toBeGreaterThan(0)
    
    // Check that error messages are helpful
    // Error should mention OPENAI_API_KEY (either in message or in missing array)
    const hasOpenAIInErrors = result.errors.some(e => e.includes('OPENAI_API_KEY'))
    const hasOpenAIInMissing = result.missing.includes('OPENAI_API_KEY')
    expect(hasOpenAIInErrors || hasOpenAIInMissing).toBe(true)
    
    // At least one error should have remediation info
    const hasRemediation = result.errors.some(e => 
      e.includes('Remediation') || e.includes('Get this from') || e.includes('platform.openai.com')
    )
    expect(hasRemediation).toBe(true)
  })

  it('should allow optional vars to be missing in development', async () => {
    // Use Object.defineProperty to override NODE_ENV for test
    const originalNodeEnv = process.env.NODE_ENV
    Object.defineProperty(process.env, 'NODE_ENV', {
      value: 'development',
      writable: true,
      configurable: true,
    })
    
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key'
    process.env.OPENAI_API_KEY = 'sk-test-key'
    
    // Optional vars missing
    delete process.env.STRIPE_SECRET_KEY
    delete process.env.STRIPE_WEBHOOK_SECRET
    delete process.env.GOOGLE_CLIENT_ID

    const { validateEnv } = await getEnvModule()
    const result = validateEnv()
    expect(result.valid).toBe(true) // Should still be valid
    expect(result.warnings.length).toBeGreaterThan(0)
    
    // Restore original NODE_ENV
    Object.defineProperty(process.env, 'NODE_ENV', {
      value: originalNodeEnv,
      writable: true,
      configurable: true,
    })
  })

  it('should warn about Stripe vars in production when billing enabled', async () => {
    // Use Object.defineProperty to override NODE_ENV for test
    const originalNodeEnv = process.env.NODE_ENV
    Object.defineProperty(process.env, 'NODE_ENV', {
      value: 'production',
      writable: true,
      configurable: true,
    })
    
    process.env.ENABLE_BILLING = 'true'
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key'
    process.env.OPENAI_API_KEY = 'sk-test-key'
    
    // Stripe vars missing (but optional, so validation should pass)
    delete process.env.STRIPE_SECRET_KEY
    delete process.env.STRIPE_WEBHOOK_SECRET

    const { validateEnv } = await getEnvModule()
    const result = validateEnv()
    // Validation should pass (Stripe vars are optional)
    expect(result.valid).toBe(true)
    // Should have warnings about missing Stripe vars when billing is enabled
    expect(result.warnings.length).toBeGreaterThan(0)
    expect(result.warnings.some(w => w.includes('STRIPE'))).toBe(true)
    expect(result.warnings.some(w => w.includes('ENABLE_BILLING') || w.includes('billing'))).toBe(true)
    
    // Restore original NODE_ENV
    Object.defineProperty(process.env, 'NODE_ENV', {
      value: originalNodeEnv,
      writable: true,
      configurable: true,
    })
  })

  it('should validate URL format for NEXT_PUBLIC_SUPABASE_URL', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'not-a-url'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key'
    process.env.OPENAI_API_KEY = 'sk-test-key'

    const { validateEnv } = await getEnvModule()
    const result = validateEnv()
    expect(result.valid).toBe(false)
    expect(result.errors.length).toBeGreaterThan(0)
    expect(result.errors.some(e => e.includes('NEXT_PUBLIC_SUPABASE_URL'))).toBe(true)
  })

  it('should validate OpenAI API key format', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key'
    process.env.OPENAI_API_KEY = 'invalid-key' // Missing 'sk-' prefix

    const { validateEnv } = await getEnvModule()
    const result = validateEnv()
    expect(result.valid).toBe(false)
    expect(result.errors.length).toBeGreaterThan(0)
    expect(result.errors.some(e => e.includes('OPENAI_API_KEY'))).toBe(true)
  })

  it('should provide formatted validation message', async () => {
    delete process.env.OPENAI_API_KEY

    const { getEnvValidationMessage } = await getEnvModule()
    const message = getEnvValidationMessage()
    expect(message).toContain('Environment Validation Failed')
    expect(message).toContain('OPENAI_API_KEY')
    expect(message).toContain('Remediation')
  })

  it('should return true for isEnvValid when valid', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key'
    process.env.OPENAI_API_KEY = 'sk-test-key'

    const { isEnvValid } = await getEnvModule()
    expect(isEnvValid()).toBe(true)
  })

  it('should return false for isEnvValid when invalid', async () => {
    delete process.env.OPENAI_API_KEY

    const { isEnvValid } = await getEnvModule()
    expect(isEnvValid()).toBe(false)
  })
})
