/**
 * PHASE 1: Migration Verification Tests
 */

import { describe, it, expect, vi } from 'vitest'

// Mock Supabase BEFORE imports
vi.mock('@/lib/supabase/server', () => {
  const createThenableChain = () => {
    const chain: any = {
      from: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      select: vi.fn(() => chain),
      update: vi.fn(() => chain),
      delete: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      neq: vi.fn(() => chain),
      gt: vi.fn(() => chain),
      gte: vi.fn(() => chain),
      lt: vi.fn(() => chain),
      lte: vi.fn(() => chain),
      like: vi.fn(() => chain),
      ilike: vi.fn(() => chain),
      is: vi.fn(() => chain),
      in: vi.fn(() => chain),
      contains: vi.fn(() => chain),
      or: vi.fn(() => chain),
      and: vi.fn(() => chain),
      order: vi.fn(() => chain),
      limit: vi.fn(() => Promise.resolve({ data: [], error: null })), // Table exists (no error)
      range: vi.fn(() => chain),
      single: vi.fn(() => Promise.resolve({ data: null, error: null })),
      maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
      then: vi.fn((resolve) => Promise.resolve({ data: [], error: null }).then(resolve)),
      catch: vi.fn((reject) => Promise.resolve({ data: [], error: null }).catch(reject)),
    }
    return chain
  }
  
  const queryChain = createThenableChain()
  
  return {
    createClient: vi.fn(async () => ({
      from: vi.fn(() => queryChain),
    })),
  }
})

import { verifyMigrations, verifySchemaIntegrity } from '../lib/executeos/migration-verification'

describe('PHASE 1: Migration Verification', () => {
  it('should verify all migrations 070-075', async () => {
    // Mock all table checks to succeed (no error = table exists)
    const { createClient } = await import('@/lib/supabase/server')
    const mockSupabase = await createClient() as any
    const queryChain = mockSupabase.from()
    
    // Mock limit() to resolve with no error (table exists)
    queryChain.limit.mockResolvedValue({ data: [], error: null })

    const verifications = await verifyMigrations()

    expect(verifications.length).toBe(6)
    expect(verifications.every(v => v.migration.startsWith('070_'))).toBe(true)

    // Check each migration
    const migrationIds = verifications.map(v => v.migration)
    expect(migrationIds).toContain('070_risk_intelligence')
    expect(migrationIds).toContain('070_action_reversal')
    expect(migrationIds).toContain('070_chaos_hardening')
    expect(migrationIds).toContain('070_confidence_dial')
    expect(migrationIds).toContain('070_memory_correction')
    expect(migrationIds).toContain('070_onboarding')
    
    // All should be verified (tables exist)
    expect(verifications.every(v => v.verified)).toBe(true)
  })

  it('should verify schema integrity', async () => {
    // Mock all table checks to succeed (no error = table exists)
    const { createClient } = await import('@/lib/supabase/server')
    const mockSupabase = await createClient() as any
    const queryChain = mockSupabase.from()
    
    // Mock limit() to resolve with no error (table exists)
    queryChain.limit.mockResolvedValue({ data: [], error: null })

    const schema = await verifySchemaIntegrity()

    expect(schema.tables.length).toBeGreaterThan(0)
    expect(schema.overall).toBe('pass')
    
    // Check required tables
    const tableNames = schema.tables.map(t => t.name)
    expect(tableNames).toContain('risk_assessments')
    expect(tableNames).toContain('action_reversals')
    expect(tableNames).toContain('execution_states')
    expect(tableNames).toContain('user_confidence_dial')
    expect(tableNames).toContain('memory_corrections')
    expect(tableNames).toContain('user_onboarding')
    
    // All tables should exist
    expect(schema.tables.every(t => t.exists)).toBe(true)
  })
})
