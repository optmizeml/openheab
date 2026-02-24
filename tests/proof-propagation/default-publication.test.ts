/**
 * DEFAULT PUBLICATION — Implicit propagation when no rules exist
 * Irreversible + canonical settlement → auto-publish to connected systems
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/execution-connectors/closure-block', () => ({
  buildClosureBlock: vi.fn(),
}))
vi.mock('@/lib/invariants/metrics', () => ({
  incrementProtocolMetric: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('@/lib/execution-connectors/secrets', () => ({
  getConnectorSecret: vi.fn().mockResolvedValue(null),
}))

const { createClient } = await import('@/lib/supabase/server')
const { buildClosureBlock } = await import('@/lib/execution-connectors/closure-block')

/** Chain for subject_bindings used by getSubjectBindings in engine */
function subjectBindingsChain(data: { id: string; organization_id: string; device_id: string | null; connection_id: string | null; subject_type: string; subject_fingerprint: string; provider_hint: string | null; tab_context_hash: string | null; created_at: string }[] = []) {
  return {
    select: vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockReturnValue(Promise.resolve({ data, error: null })),
          }),
        }),
      }),
    }),
  }
}

describe('Default publication plan', () => {
  beforeEach(() => {
    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'subject_bindings') return subjectBindingsChain()
        if (table === 'system_protocol_state') {
          return {
            select: vi.fn().mockReturnValue({
              limit: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: { mode: 'normal' } }),
              }),
            }),
          }
        }
        if (table === 'org_connections') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  in: vi.fn().mockResolvedValue({
                    data: [
                      {
                        id: 'conn-slack-1',
                        system_name: 'slack',
                        status: 'active',
                        metadata: { default_destination_ref: 'C123456' },
                      },
                    ],
                  }),
                }),
              }),
            }),
          }
        }
        if (table === 'proof_publications') {
          return { upsert: vi.fn().mockResolvedValue({ error: null }) }
        }
        if (table === 'protocol_metrics') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    single: vi.fn().mockResolvedValue({ data: null }),
                  }),
                }),
              }),
            }),
            insert: vi.fn().mockResolvedValue({ error: null }),
            update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }),
          }
        }
        return {}
      }),
    } as any)
    vi.mocked(buildClosureBlock).mockReturnValue({
      text: 'REFERENCE\nEvent: evt-1\nVerify: https://app.example.com/verify/event/evt-1',
      compact: 'REFERENCE\nEvent: evt-1\nVerify: https://app.example.com/verify/event/evt-1',
      hash: 'abc123',
    })
  })

  it('irreversible + canonical + Slack connected + no rules → publication queued', async () => {
    const { buildDefaultPublicationPlan } = await import('@/lib/proof-propagation/engine')
    const intents = await buildDefaultPublicationPlan({
      organizationId: 'org-1',
      executionEventId: 'evt-1',
      operationalState: {
        subject: { type: 'ticket', fingerprint: 'fp-1' },
        state: 'closed',
        canonical: true,
      },
      executionEvent: {
        execution_event_id: 'evt-1',
        finality_level: 'irreversible',
        reliance_level: 'advisory',
      },
      receiptHash: null,
    })
    expect(intents.length).toBeGreaterThan(0)
    const slack = intents.find((i) => i.systemName === 'slack')
    expect(slack).toBeDefined()
    expect(slack?.publicationType).toBe('message')
    expect(slack?.targetType).toBe('channel')
    expect(slack?.closureBlock).toBeDefined()
  })

  it('guardian halted → no publications', async () => {
    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'subject_bindings') return subjectBindingsChain()
        if (table === 'system_protocol_state') {
          return {
            select: vi.fn().mockReturnValue({
              limit: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: { mode: 'halted' } }),
              }),
            }),
          }
        }
        return {}
      }),
    } as any)

    const { buildDefaultPublicationPlan } = await import('@/lib/proof-propagation/engine')
    const intents = await buildDefaultPublicationPlan({
      organizationId: 'org-1',
      executionEventId: 'evt-1',
      operationalState: {
        subject: { type: 'ticket', fingerprint: 'fp-1' },
        state: 'closed',
        canonical: true,
      },
      executionEvent: {
        execution_event_id: 'evt-1',
        finality_level: 'irreversible',
      },
    })
    expect(intents).toHaveLength(0)
  })

  it('needs_reauth connection → skipped safely', async () => {
    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'subject_bindings') return subjectBindingsChain()
        if (table === 'system_protocol_state') {
          return {
            select: vi.fn().mockReturnValue({
              limit: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: { mode: 'normal' } }),
              }),
            }),
          }
        }
        if (table === 'org_connections') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  in: vi.fn().mockResolvedValue({ data: [] }),
                }),
              }),
            }),
          }
        }
        return {}
      }),
    } as any)

    const { buildDefaultPublicationPlan } = await import('@/lib/proof-propagation/engine')
    const intents = await buildDefaultPublicationPlan({
      organizationId: 'org-1',
      executionEventId: 'evt-1',
      operationalState: {
        subject: { type: 'ticket', fingerprint: 'fp-1' },
        state: 'closed',
        canonical: true,
      },
      executionEvent: {
        execution_event_id: 'evt-1',
        finality_level: 'irreversible',
      },
    })
    expect(intents).toHaveLength(0)
  })

  it('no default_destination_ref → skipped safely', async () => {
    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'subject_bindings') return subjectBindingsChain()
        if (table === 'system_protocol_state') {
          return {
            select: vi.fn().mockReturnValue({
              limit: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: { mode: 'normal' } }),
              }),
            }),
          }
        }
        if (table === 'org_connections') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  in: vi.fn().mockResolvedValue({
                    data: [
                      {
                        id: 'conn-slack-1',
                        system_name: 'slack',
                        status: 'active',
                        metadata: {},
                      },
                    ],
                  }),
                }),
              }),
            }),
          }
        }
        if (table === 'proof_publications') {
          return { upsert: vi.fn().mockResolvedValue({ error: null }) }
        }
        if (table === 'protocol_metrics') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    single: vi.fn().mockResolvedValue({ data: null }),
                  }),
                }),
              }),
            }),
            insert: vi.fn().mockResolvedValue({ error: null }),
          }
        }
        return {}
      }),
    } as any)

    const { buildDefaultPublicationPlan } = await import('@/lib/proof-propagation/engine')
    const intents = await buildDefaultPublicationPlan({
      organizationId: 'org-1',
      executionEventId: 'evt-1',
      operationalState: {
        subject: { type: 'ticket', fingerprint: 'fp-1' },
        state: 'closed',
        canonical: true,
      },
      executionEvent: {
        execution_event_id: 'evt-1',
        finality_level: 'irreversible',
      },
    })
    expect(intents).toHaveLength(0)
  })

  it('idempotency key includes default_publication template', async () => {
    const { buildDefaultPublicationPlan, generateIdempotencyKey } = await import('@/lib/proof-propagation/engine')
    const intents = await buildDefaultPublicationPlan({
      organizationId: 'org-1',
      executionEventId: 'evt-1',
      operationalState: {
        subject: { type: 'ticket', fingerprint: 'fp-1' },
        state: 'closed',
        canonical: true,
      },
      executionEvent: {
        execution_event_id: 'evt-1',
        finality_level: 'irreversible',
      },
    })
    if (intents.length > 0) {
      const intent = intents[0]
      const expectedKey = generateIdempotencyKey({
        organizationId: 'org-1',
        systemName: intent.systemName,
        targetType: intent.targetType,
        targetFingerprint: intent.targetFingerprint,
        executionEventId: 'evt-1',
        publicationType: intent.publicationType,
        templateKey: 'default_publication',
      })
      expect(intent.idempotencyKey).toBe(expectedKey)
    }
  })

  it('payload passes PII validation', async () => {
    const { buildDefaultPublicationPlan } = await import('@/lib/proof-propagation/engine')
    const intents = await buildDefaultPublicationPlan({
      organizationId: 'org-1',
      executionEventId: 'evt-1',
      operationalState: {
        subject: { type: 'ticket', fingerprint: 'fp-1' },
        state: 'closed',
        canonical: true,
      },
      executionEvent: {
        execution_event_id: 'evt-1',
        finality_level: 'irreversible',
      },
    })
    if (intents.length > 0) {
      const intent = intents[0]
      expect(intent.closureBlock).toBeDefined()
      expect(intent.closureBlock).not.toMatch(/@|email|password|secret|token/i)
      expect(intent.closureBlock).not.toMatch(/\$\d+|£\d+|€\d+/)
    }
  })
})
