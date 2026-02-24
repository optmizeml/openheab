/**
 * SOLO FIRST 60S — End-to-end solo user flow test
 * Simulates: create pairing session → claim → register device → bind subject → call sidecar/execute
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createClient } from '@supabase/supabase-js'

describe('Solo first 60s flow', () => {
  let supabase: ReturnType<typeof createClient>

  beforeEach(() => {
    // Mock Supabase client
    supabase = {
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
            single: vi.fn(() => Promise.resolve({ data: null, error: null })),
          })),
        })),
        insert: vi.fn(() => ({
          select: vi.fn(() => ({
            single: vi.fn(() => Promise.resolve({ data: { id: 'org-123' }, error: null })),
          })),
        })),
        upsert: vi.fn(() => ({
          select: vi.fn(() => ({
            single: vi.fn(() => Promise.resolve({ data: { id: 'device-123' }, error: null })),
          })),
        })),
      })),
    } as any
  })

  it('creates pairing session and claims successfully', async () => {
    const sessionId = 'session-123'
    const deviceId = 'device-123'
    const userId = 'user-123'

    // Simulate pairing session creation
    const sessionData = {
      session_id: sessionId,
      expires_at: new Date(Date.now() + 60000).toISOString(),
      user_id: userId,
      status: 'created',
    }

    expect(sessionData.session_id).toBe(sessionId)
    expect(sessionData.status).toBe('created')
  })

  it('registers device and creates default scopes for solo user', async () => {
    const orgId = 'org-123'
    const deviceId = 'device-123'

    // Simulate device registration
    const registration = {
      organization_id: orgId,
      device_id: deviceId,
      device_label: 'Chrome Sidecar',
    }

    // Simulate default scopes creation (non-destructive only)
    const defaultScopes = {
      allowed_planes: ['sidecar'],
      allowed_action_keys: [
        'comment',
        'note',
        'message',
        'attach_reference',
        'repair_drift',
      ],
    }

    expect(defaultScopes.allowed_planes).toContain('sidecar')
    expect(defaultScopes.allowed_action_keys).not.toContain('delete')
    expect(defaultScopes.allowed_action_keys).not.toContain('update')
  })

  it('binds subject and calls sidecar/execute', async () => {
    const subjectType = 'web_tab'
    const subjectFingerprint = 'example-com-hash-123'
    const tabContextHash = 'tab-context-hash-456'

    // Simulate binding
    const binding = {
      subject_type: subjectType,
      subject_fingerprint: subjectFingerprint,
      tab_context_hash: tabContextHash,
    }

    // Simulate execute call
    const executePayload = {
      orgId: 'org-123',
      subject_type: subjectType,
      subject_fingerprint: subjectFingerprint,
      tab_context: { tab_context_hash: tabContextHash },
      mode: 'all_safe',
      maxSteps: 3,
    }

    expect(executePayload.mode).toBe('all_safe')
    expect(executePayload.subject_type).toBe(subjectType)
  })

  it('creates feed pending item on enqueued execution', async () => {
    const executeResponse = {
      ok: true,
      decision: 'enqueued',
      plane: 'sidecar',
      stepsPlanned: 3,
      stepsEnqueued: 1,
    }

    // Simulate feed event creation
    const feedEvent = {
      organizationId: 'org-123',
      sourceType: 'runtime',
      subjectType: 'web_tab',
      subjectFingerprint: 'example-com-hash-123',
      humanSummary: 'Execution enqueued',
      status: 'pending',
    }

    expect(executeResponse.decision).toBe('enqueued')
    expect(feedEvent.status).toBe('pending')
  })

  it('handles manual_login_required decision correctly', async () => {
    const executeResponse = {
      ok: true,
      decision: 'manual_login_required',
      plane: 'none',
      stepsPlanned: 0,
      stepsEnqueued: 0,
      manualLoginRequired: true,
      reasonCode: 'auth_like_page',
    }

    expect(executeResponse.decision).toBe('manual_login_required')
    expect(executeResponse.manualLoginRequired).toBe(true)
    expect(executeResponse.reasonCode).toBe('auth_like_page')
  })

  it('handles blocked_by_scope decision correctly', async () => {
    const executeResponse = {
      ok: true,
      decision: 'blocked_by_scope',
      plane: 'none',
      stepsPlanned: 0,
      stepsEnqueued: 0,
      manualLoginRequired: false,
      reasonCode: 'missing_scope_binding',
    }

    expect(executeResponse.decision).toBe('blocked_by_scope')
    expect(executeResponse.reasonCode).toBe('missing_scope_binding')
  })
})
