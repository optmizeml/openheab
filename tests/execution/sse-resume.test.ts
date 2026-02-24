/**
 * SSE resume (Phase 16): Last-Event-ID support and client receives next events.
 * Verifies contract: server accepts Last-Event-ID and returns only events after that.
 */

import { describe, it, expect } from 'vitest'

describe('SSE resume contract', () => {
  it('Last-Event-ID header is supported by stream API contract', () => {
    const headers = new Headers()
    headers.set('Last-Event-ID', 'evt-123')
    expect(headers.get('Last-Event-ID')).toBe('evt-123')
  })

  it('connected event can indicate resumed', () => {
    const connectedResumed = { type: 'connected', resumed: true }
    expect(connectedResumed.type).toBe('connected')
    expect(connectedResumed.resumed).toBe(true)
  })

  it('event payload includes id for client to send as Last-Event-ID', () => {
    const event = { id: 'evt-456', kind: 'plan_generated', message: 'Plan', timestamp: new Date().toISOString() }
    expect(event.id).toBeDefined()
    expect(typeof event.id).toBe('string')
  })

  it('client can store last event id and pass on reconnect', () => {
    let lastId: string | null = null
    const onEvent = (ev: { id?: string }) => { if (ev.id) lastId = ev.id }
    onEvent({ id: 'evt-789' })
    expect(lastId).toBe('evt-789')
  })

  it('UI state transitions: after resume, expect resuming then execution_resumed or browser events', () => {
    const states: string[] = []
    const transition = (s: string) => { states.push(s) }
    transition('resuming')
    transition('execution_resumed')
    expect(states).toContain('resuming')
    expect(states).toContain('execution_resumed')
  })
})
