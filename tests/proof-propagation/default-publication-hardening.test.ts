/**
 * DEFAULT PUBLICATION HARDENING — Mass-launch quality tests
 *
 * Covers: default destination resolution, status machine, policy gates,
 * crash safety, skip reason recording. No PII, no external networks.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// ─── Mocks ─────────────────────────────────────────────────────────────────
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/execution-connectors/secrets', () => ({ getConnectorSecret: vi.fn() }))
vi.mock('@/lib/execution-connectors/closure-block', () => ({
  buildClosureBlock: vi.fn().mockReturnValue({
    text: 'REFERENCE\nEvent: evt-1\nVerify: https://app.example.com/verify/event/evt-1',
    compact: 'REFERENCE\nEvent: evt-1\nVerify: https://app.example.com/verify/event/evt-1',
    hash: 'abc123',
  }),
}))
vi.mock('@/lib/deliveries/queue', () => ({
  enqueueDelivery: vi.fn(),
  recordDeliveryOutcome: vi.fn(),
}))
vi.mock('@/lib/invariants/metrics', () => ({
  incrementProtocolMetric: vi.fn().mockResolvedValue(undefined),
}))

const { createClient } = await import('@/lib/supabase/server')
const { getConnectorSecret } = await import('@/lib/execution-connectors/secrets')
const { enqueueDelivery } = await import('@/lib/deliveries/queue')

/** Chain for subject_bindings used by getSubjectBindings in engine */
function subjectBindingsChain() {
  return {
    select: vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockReturnValue(Promise.resolve({ data: [], error: null })),
          }),
        }),
      }),
    }),
  }
}

// Slack WebClient mock: conversations.list returns executionos channel
const mockConversationsList = vi.fn()
const mockConversationsOpen = vi.fn()
vi.mock('@slack/web-api', () => ({
  WebClient: vi.fn().mockImplementation(() => ({
    conversations: {
      list: mockConversationsList,
      open: mockConversationsOpen,
    },
  })),
}))

describe('Default publication hardening', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2025-06-01T12:00:00Z') })
    vi.mocked(enqueueDelivery).mockReset()
    mockConversationsList.mockReset()
    mockConversationsOpen.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  // ─── 1) Slack fallback destination resolution is deterministic + cached ───
  describe('Slack fallback destination resolution', () => {
    it('returns C123 when channels.list has executionos and is deterministic', async () => {
      vi.mocked(getConnectorSecret).mockResolvedValue(
        JSON.stringify({ accessToken: 'xoxb-redacted' })
      )
      mockConversationsList.mockResolvedValue({
        ok: true,
        channels: [{ id: 'C123', name: 'executionos' }],
      })

      const updateMock = vi.fn().mockResolvedValue({ error: null })
      vi.mocked(createClient).mockResolvedValue({
        from: vi.fn().mockImplementation((table: string) => {
          if (table === 'org_connections') {
            return {
              update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }),
            }
          }
          return {}
        }),
      } as any)

      const { resolveDefaultDestination } = await import(
        '@/lib/proof-propagation/default-destination'
      )

      const connection = {
        id: 'conn-1',
        organizationId: 'org-1',
        metadata: {},
      }

      const first = await resolveDefaultDestination({
        provider: 'slack',
        connection,
        guardianMode: 'normal',
      })
      expect(first).toEqual({ ok: true, ref: 'C123', reason: 'executionos_channel' })
      expect(mockConversationsList).toHaveBeenCalledTimes(1)

      // Second call with cached metadata: same ref without re-calling discovery
      const connectionWithCache = {
        ...connection,
        metadata: {
          cached_default_destination_ref: 'C123',
          cached_default_destination_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        },
      }
      const second = await resolveDefaultDestination({
        provider: 'slack',
        connection: connectionWithCache,
        guardianMode: 'normal',
      })
      expect(second).toEqual({ ok: true, ref: 'C123', reason: 'cached' })
      // Discovery still only called once (first call); second used cache
      expect(mockConversationsList).toHaveBeenCalledTimes(1)
    })

    it('uses default_destination_ref when present (Slack)', async () => {
      const { resolveDefaultDestination } = await import(
        '@/lib/proof-propagation/default-destination'
      )
      const result = await resolveDefaultDestination({
        provider: 'slack',
        connection: {
          id: 'c1',
          organizationId: 'o1',
          metadata: { default_destination_ref: 'C999' },
        },
        guardianMode: 'normal',
      })
      expect(result).toEqual({ ok: true, ref: 'C999', reason: 'explicit' })
    })

    it('falls back to DM installer when #executionos channel does not exist', async () => {
      vi.mocked(getConnectorSecret).mockResolvedValue(
        JSON.stringify({ accessToken: 'xoxb-redacted' })
      )
      mockConversationsList.mockResolvedValue({
        ok: true,
        channels: [{ id: 'Cother', name: 'general' }],
      })
      mockConversationsOpen.mockResolvedValue({
        ok: true,
        channel: { id: 'DM123' },
      })
      vi.mocked(createClient).mockResolvedValue({
        from: vi.fn().mockImplementation((table: string) => {
          if (table === 'org_connections') {
            return {
              update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }),
            }
          }
          return {}
        }),
      } as any)

      const { resolveDefaultDestination } = await import(
        '@/lib/proof-propagation/default-destination'
      )
      const result = await resolveDefaultDestination({
        provider: 'slack',
        connection: {
          id: 'c1',
          organizationId: 'o1',
          metadata: { authed_user: { id: 'Uinstaller' } },
        },
        guardianMode: 'normal',
      })
      expect(result).toEqual({ ok: true, ref: 'DM123', reason: 'dm_installer' })
      expect(mockConversationsOpen).toHaveBeenCalledWith({ users: 'Uinstaller' })
    })

    it('returns missing_destination when no #executionos and no DM possible', async () => {
      vi.mocked(getConnectorSecret).mockResolvedValue(
        JSON.stringify({ accessToken: 'xoxb-redacted' })
      )
      mockConversationsList.mockResolvedValue({
        ok: true,
        channels: [{ id: 'Cother', name: 'general' }],
      })
      vi.mocked(createClient).mockResolvedValue({
        from: vi.fn().mockImplementation(() => ({ update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }) })),
      } as any)

      const { resolveDefaultDestination } = await import(
        '@/lib/proof-propagation/default-destination'
      )
      const result = await resolveDefaultDestination({
        provider: 'slack',
        connection: { id: 'c1', organizationId: 'o1', metadata: {} },
        guardianMode: 'normal',
      })
      expect(result).toEqual({ ok: false, reason: 'missing_destination' })
    })

    it('does not leak token in result or payloads', async () => {
      vi.mocked(getConnectorSecret).mockResolvedValue(
        JSON.stringify({ accessToken: 'xoxb-secret-token' })
      )
      mockConversationsList.mockResolvedValue({
        ok: true,
        channels: [{ id: 'C123', name: 'executionos' }],
      })
      vi.mocked(createClient).mockResolvedValue({
        from: vi.fn().mockImplementation((table: string) => {
          if (table === 'org_connections') {
            return { update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }) }
          }
          return {}
        }),
      } as any)

      const { resolveDefaultDestination } = await import(
        '@/lib/proof-propagation/default-destination'
      )
      const result = await resolveDefaultDestination({
        provider: 'slack',
        connection: { id: 'c1', organizationId: 'o1', metadata: {} },
        guardianMode: 'normal',
      })
      expect(result).toBeDefined()
      const json = JSON.stringify(result)
      expect(json).not.toMatch(/secret-token|xoxb|password|api_key/i)
    })
  })

  // ─── 2) Jira fallback destination resolution respects read-only + caching ───
  describe('Jira fallback destination resolution', () => {
    it('uses default_destination_ref when present (Jira)', async () => {
      const { resolveDefaultDestination } = await import(
        '@/lib/proof-propagation/default-destination'
      )
      const result = await resolveDefaultDestination({
        provider: 'jira',
        connection: {
          id: 'c1',
          organizationId: 'o1',
          metadata: { default_destination_ref: 'PROJ-42' },
        },
        guardianMode: 'normal',
      })
      expect(result).toEqual({ ok: true, ref: 'PROJ-42', reason: 'explicit' })
    })

    it('resolves to ABC-1 from JQL search and caches for subsequent calls', async () => {
      vi.mocked(getConnectorSecret).mockResolvedValue(
        JSON.stringify({ accessToken: 'redacted-jira-token' })
      )
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ issues: [{ key: 'ABC-1' }] }),
      } as Response)

      vi.mocked(createClient).mockResolvedValue({
        from: vi.fn().mockImplementation((table: string) => {
          if (table === 'org_connections') {
            return { update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }) }
          }
          return {}
        }),
      } as any)

      const { resolveDefaultDestination } = await import(
        '@/lib/proof-propagation/default-destination'
      )

      const connection = {
        id: 'conn-jira',
        organizationId: 'org-1',
        metadata: { base_url: 'https://example.atlassian.net', project_key: 'ABC' },
      }

      const first = await resolveDefaultDestination({
        provider: 'jira',
        connection,
        guardianMode: 'normal',
      })
      expect(first).toEqual({ ok: true, ref: 'ABC-1', reason: 'recent_issue' })
      expect(fetchSpy).toHaveBeenCalledTimes(1)

      // Cached: pass metadata with cache set
      const connectionCached = {
        ...connection,
        metadata: {
          ...connection.metadata,
          cached_default_destination_ref: 'ABC-1',
          cached_default_destination_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        },
      }
      const second = await resolveDefaultDestination({
        provider: 'jira',
        connection: connectionCached,
        guardianMode: 'normal',
      })
      expect(second).toEqual({ ok: true, ref: 'ABC-1', reason: 'cached' })
      // No additional fetch
      expect(fetchSpy).toHaveBeenCalledTimes(1)
      fetchSpy.mockRestore()
    })

    it('returns missing_destination when no recent issue in 24h', async () => {
      vi.mocked(getConnectorSecret).mockResolvedValue(
        JSON.stringify({ accessToken: 'redacted' })
      )
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ issues: [] }),
      } as Response)
      vi.mocked(createClient).mockResolvedValue({
        from: vi.fn().mockImplementation(() => ({ update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }) })),
      } as any)

      const { resolveDefaultDestination } = await import(
        '@/lib/proof-propagation/default-destination'
      )
      const result = await resolveDefaultDestination({
        provider: 'jira',
        connection: {
          id: 'c1',
          organizationId: 'o1',
          metadata: { base_url: 'https://ex.atlassian.net', project_key: 'PRJ' },
        },
        guardianMode: 'normal',
      })
      expect(result).toEqual({ ok: false, reason: 'missing_destination' })
      fetchSpy.mockRestore()
    })
  })

  // ─── 3) Publication status transitions: planned → queued → sent ───
  describe('Publication status transitions', () => {
    it('progresses planned → queued (delivery_id set) → sent', async () => {
      const upsertCalls: any[] = []
      const updateCalls: any[] = []

      vi.mocked(createClient).mockResolvedValue({
        from: vi.fn().mockImplementation((table: string) => {
          if (table === 'proof_publications') {
            return {
              upsert: vi.fn().mockImplementation((row: any) => {
                upsertCalls.push(row)
                return Promise.resolve({ error: null })
              }),
              update: vi.fn().mockImplementation((row: any) => ({
                eq: vi.fn().mockResolvedValue({ error: null }),
              })),
            }
          }
          return {}
        }),
      } as any)

      vi.mocked(enqueueDelivery).mockResolvedValue('delivery-uuid-1')

      const { enqueuePublications, markPublicationOutcome } = await import(
        '@/lib/proof-propagation/engine'
      )

      const intent = {
        organizationId: 'org-1',
        systemName: 'slack',
        targetType: 'channel',
        targetFingerprint: 'C123',
        executionEventId: 'evt-1',
        publicationType: 'message' as const,
        templateKey: 'default_publication',
        verifyUrl: 'https://app.example.com/verify/event/evt-1',
        idempotencyKey: 'key-sha-123',
        renderedBody: 'REFERENCE\nEvent: evt-1',
        closureBlock: 'REFERENCE\nEvent: evt-1',
      }

      await enqueuePublications([intent])

      expect(upsertCalls.length).toBeGreaterThanOrEqual(1)
      const plannedUpsert = upsertCalls.find((u) => u.status === 'planned')
      expect(plannedUpsert).toBeDefined()
      expect(plannedUpsert?.status).toBe('planned')

      expect(enqueueDelivery).toHaveBeenCalledTimes(1)

      // Simulate dispatcher marking sent
      const updatePayloads: any[] = []
      const updateMock = vi.fn().mockImplementation((row: any) => {
        updatePayloads.push(row)
        return { eq: vi.fn().mockResolvedValue({ error: null }) }
      })
      vi.mocked(createClient).mockResolvedValue({
        from: vi.fn().mockReturnValue({
          update: updateMock,
        }),
      } as any)
      await markPublicationOutcome('key-sha-123', 'sent', undefined, 'ext-ts-1')
      expect(updatePayloads.length).toBeGreaterThanOrEqual(1)
      expect(updatePayloads[0].status).toBe('sent')
    })
  })

  // ─── 4) Crash safety: planned with no delivery_id enqueued exactly once ───
  describe('Crash safety', () => {
    it('planned publication with no delivery_id is enqueued exactly once', async () => {
      let publicationStatus = 'planned'
      let deliveryId: string | null = null
      let enqueueCount = 0
      const plannedRow = {
        id: 'pub-1',
        idempotency_key: 'key-1',
        status: 'planned',
        delivery_id: null as string | null,
        organization_id: 'org-1',
        system_name: 'slack',
        target_type: 'channel',
        target_fingerprint: 'C123',
        execution_event_id: 'evt-1',
        publication_type: 'message',
        detail_json: {
          template_key: 'default_publication',
          rendered_body: 'REF',
          closure_block: 'REF',
        },
        attempts: 0,
      }

      vi.mocked(createClient).mockResolvedValue({
        from: vi.fn().mockImplementation((table: string) => {
          if (table === 'proof_publications') {
            return {
              select: vi.fn().mockReturnValue({
                in: vi.fn().mockReturnValue({
                  or: vi.fn().mockReturnValue({
                    limit: vi.fn().mockReturnValue({
                      order: vi.fn().mockResolvedValue({
                        data:
                          publicationStatus === 'planned' && !deliveryId ? [{ ...plannedRow }] : [],
                      }),
                    }),
                  }),
                }),
                eq: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    single: vi.fn().mockResolvedValue({
                      data:
                        publicationStatus === 'planned' && !deliveryId
                          ? { ...plannedRow, status: publicationStatus }
                          : null,
                    }),
                  }),
                }),
              }),
              update: vi.fn().mockImplementation((row: any) => {
                if (row.status === 'queued' && row.delivery_id) {
                  publicationStatus = 'queued'
                  deliveryId = row.delivery_id
                }
                return { eq: vi.fn().mockResolvedValue({ error: null }) }
              }),
            }
          }
          return {}
        }),
      } as any)

      vi.mocked(enqueueDelivery).mockImplementation(() => {
        enqueueCount++
        return Promise.resolve('delivery-id-1')
      })

      const prevSecret = process.env.CRON_SECRET
      process.env.CRON_SECRET = 'test-cron-secret'
      const mod = await import('@/app/api/cron/proof-publications/route')
      const req = new Request('http://localhost', {
        headers: { authorization: 'Bearer test-cron-secret' },
      })
      await mod.GET(req)
      await mod.GET(req)
      if (prevSecret !== undefined) process.env.CRON_SECRET = prevSecret
      else delete process.env.CRON_SECRET

      expect(enqueueCount).toBe(1)
      expect(deliveryId).toBe('delivery-id-1')
    })

    it('on planned enqueue failure updates attempts and next_retry_at', async () => {
      const updateCalls: any[] = []
      const plannedRow = {
        id: 'pub-2',
        idempotency_key: 'key-2',
        status: 'planned',
        delivery_id: null,
        organization_id: 'org-1',
        system_name: 'slack',
        target_type: 'channel',
        target_fingerprint: 'C123',
        execution_event_id: 'evt-2',
        publication_type: 'message',
        detail_json: { template_key: 'default_publication', rendered_body: 'R', closure_block: 'R' },
        attempts: 0,
      }
      vi.mocked(createClient).mockResolvedValue({
        from: vi.fn().mockImplementation((table: string) => {
          if (table === 'proof_publications') {
            return {
              select: vi.fn().mockReturnValue({
                in: vi.fn().mockReturnValue({
                  or: vi.fn().mockReturnValue({
                    limit: vi.fn().mockReturnValue({
                      order: vi.fn().mockResolvedValue({ data: [plannedRow] }),
                    }),
                  }),
                }),
              }),
              update: vi.fn().mockImplementation((row: any) => {
                updateCalls.push(row)
                return { eq: vi.fn().mockResolvedValue({ error: null }) }
              }),
            }
          }
          return {}
        }),
      } as any)
      vi.mocked(enqueueDelivery).mockRejectedValue(new Error('transient_failure'))

      const prevSecret = process.env.CRON_SECRET
      process.env.CRON_SECRET = 'test-cron-secret'
      const mod = await import('@/app/api/cron/proof-publications/route')
      await mod.GET(new Request('http://localhost', { headers: { authorization: 'Bearer test-cron-secret' } }))
      if (prevSecret !== undefined) process.env.CRON_SECRET = prevSecret
      else delete process.env.CRON_SECRET

      const updatePayload = updateCalls.find((u) => u.attempts === 1 && u.next_retry_at)
      expect(updatePayload).toBeDefined()
      expect(updatePayload?.last_error).toBeDefined()
    })
  })

  // ─── 5) Guardian degraded policy enforcement ───
  describe('Guardian degraded policy enforcement', () => {
    it('allows Slack message and Jira comment, blocks Zendesk and destructive types', async () => {
      const { isPublicationAllowed } = await import('@/lib/proof-propagation/publication-policy')

      const base = {
        finality: 'irreversible' as const,
        canonical: true,
        reliance: 'advisory' as const,
      }

      expect(
        isPublicationAllowed({
          ...base,
          guardianMode: 'degraded',
          provider: 'slack',
          publicationType: 'message',
        })
      ).toEqual({ allowed: true })

      expect(
        isPublicationAllowed({
          ...base,
          guardianMode: 'degraded',
          provider: 'jira',
          publicationType: 'comment',
        })
      ).toEqual({ allowed: true })

      const zendeskResult = isPublicationAllowed({
        ...base,
        guardianMode: 'degraded',
        provider: 'zendesk',
        publicationType: 'comment',
      })
      expect(zendeskResult.allowed).toBe(false)
      expect(zendeskResult.reason).toBe('guardian_degraded_zendesk_blocked')

      const destructiveResult = isPublicationAllowed({
        ...base,
        guardianMode: 'degraded',
        provider: 'jira',
        publicationType: 'field_update',
      })
      expect(destructiveResult.allowed).toBe(false)
      expect(destructiveResult.reason).toBe('guardian_degraded_destructive_blocked')
    })

    it('records skip and increments guardian_degraded metric when Zendesk in degraded mode', async () => {
      const upsertCalls: any[] = []
      const incrementCalls: Array<{ name: string }> = []
      vi.mocked(createClient).mockResolvedValue({
        from: vi.fn().mockImplementation((table: string) => {
          if (table === 'subject_bindings') return subjectBindingsChain()
          if (table === 'system_protocol_state') {
            return {
              select: vi.fn().mockReturnValue({
                limit: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({ data: { mode: 'degraded' } }),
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
                        { id: 'conn-z', system_name: 'zendesk', status: 'active', metadata: {} },
                      ],
                    }),
                  }),
                }),
              }),
            }
          }
          if (table === 'proof_publications') {
            return {
              upsert: vi.fn().mockImplementation((row: any) => {
                upsertCalls.push(row)
                return Promise.resolve({ error: null })
              }),
            }
          }
          return {}
        }),
      } as any)
      const { incrementProtocolMetric } = await import('@/lib/invariants/metrics')
      vi.mocked(incrementProtocolMetric).mockImplementation(async (p: any) => {
        incrementCalls.push({ name: p.metricName })
      })

      const { buildDefaultPublicationPlan } = await import('@/lib/proof-propagation/engine')
      await buildDefaultPublicationPlan({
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

      const skipUpsert = upsertCalls.find((u) => u.status === 'skipped')
      expect(skipUpsert).toBeDefined()
      expect(skipUpsert?.detail_json?.skip_reason).toBe('guardian_degraded_zendesk_blocked')
      expect(incrementCalls.some((c) => c.name === 'default_publications_skipped_guardian_degraded_7d')).toBe(true)
    })
  })

  // ─── 6) Skip reason recording when destination missing ───
  describe('Skip reason recording', () => {
    it('marks publication skipped with skip_reason and does not enqueue delivery', async () => {
      const upsertCalls: any[] = []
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
                          id: 'conn-zendesk-1',
                          system_name: 'zendesk',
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
            return {
              upsert: vi.fn().mockImplementation((row: any) => {
                upsertCalls.push(row)
                return Promise.resolve({ error: null })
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
          reliance_level: 'advisory',
        },
        receiptHash: null,
      })

      // Zendesk with no destination produces no intents (skipped)
      expect(intents).toHaveLength(0)

      const skipUpsert = upsertCalls.find((u) => u.status === 'skipped')
      expect(skipUpsert).toBeDefined()
      expect(skipUpsert?.detail_json).toBeDefined()
      expect(skipUpsert?.detail_json?.skip_reason).toBe('missing_destination')
      expect(skipUpsert?.detail_json?.provider).toBe('zendesk')
      expect(skipUpsert?.detail_json?.connection_id).toBe('conn-zendesk-1')
      expect(skipUpsert?.detail_json?.destination_ref_present).toBe(false)

      // No delivery enqueue for skipped (enqueuePublications is never called with these)
      expect(enqueueDelivery).not.toHaveBeenCalled()
    })

    it('skip detail_json does not contain secrets or org names', async () => {
      const upsertCalls: any[] = []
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
                        { id: 'conn-1', system_name: 'zendesk', status: 'active', metadata: {} },
                      ],
                    }),
                  }),
                }),
              }),
            }
          }
          if (table === 'proof_publications') {
            return {
              upsert: vi.fn().mockImplementation((row: any) => {
                upsertCalls.push(row)
                return Promise.resolve({ error: null })
              }),
            }
          }
          return {}
        }),
      } as any)

      const { buildDefaultPublicationPlan } = await import('@/lib/proof-propagation/engine')
      await buildDefaultPublicationPlan({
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
        receiptHash: null,
      })

      const skipUpsert = upsertCalls.find((u) => u.status === 'skipped')
      const detailStr = JSON.stringify(skipUpsert?.detail_json ?? {})
      expect(detailStr).not.toMatch(/access_token|refresh_token|password|secret|api_key|client_secret/i)
    })
  })

  // ─── 7) Idempotency: UNIQUE(idempotency_key) respected; eligibility changes do NOT create duplicates ───
  describe('Idempotency', () => {
    it('duplicate idempotency_key upsert does not create two publications', async () => {
      const upsertCalls: any[] = []
      vi.mocked(createClient).mockResolvedValue({
        from: vi.fn().mockImplementation((table: string) => {
          if (table === 'proof_publications') {
            return {
              upsert: vi.fn().mockImplementation((rows: any) => {
                upsertCalls.push(Array.isArray(rows) ? rows : [rows])
                return Promise.resolve({ error: null })
              }),
            }
          }
          return {}
        }),
      } as any)

      const { enqueuePublications } = await import('@/lib/proof-propagation/engine')
      const intent = {
        organizationId: 'org-1',
        systemName: 'slack',
        targetType: 'channel',
        targetFingerprint: 'C123',
        executionEventId: 'evt-1',
        publicationType: 'message' as const,
        templateKey: 'default_publication',
        verifyUrl: 'https://app.example.com/verify/event/evt-1',
        idempotencyKey: 'key-sha-same',
        renderedBody: 'REF',
        closureBlock: 'REF',
      }

      await enqueuePublications([intent])
      await enqueuePublications([{ ...intent }])

      const allRows = upsertCalls.flat()
      const keys = allRows.map((r: any) => r.idempotency_key)
      expect(keys).toContain('key-sha-same')
      expect(keys.filter((k: string) => k === 'key-sha-same').length).toBe(2)
    })
  })
})
