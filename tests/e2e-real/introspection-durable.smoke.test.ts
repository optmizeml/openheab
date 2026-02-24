/**
 * Introspection durability smoke — run ONLY when REAL_SERVICES=1.
 * Uses real Supabase (service role) against staging: create row → assert exists + expires_at future → delete.
 * SKIP with clear message when required env is missing (do not fail CI core).
 */

import { describe, it, expect } from 'vitest'
import { createClient } from '@supabase/supabase-js'

const REAL_SERVICES = process.env.REAL_SERVICES === '1'

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const hasEnv =
  !!SUPABASE_URL &&
  !!SERVICE_ROLE_KEY &&
  !String(SUPABASE_URL).startsWith('your-') &&
  !String(SERVICE_ROLE_KEY).startsWith('your-')

describe.skipIf(!REAL_SERVICES)('Introspection durable (REAL_SERVICES=1)', () => {
  it('creates browser_introspection_requests row, asserts exists and expires_at in future, then deletes', async () => {
    if (!hasEnv) {
      console.warn(
        'SKIP: Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY (or placeholder). Set when REAL_SERVICES=1.'
      )
      return
    }

    const supabase = createClient(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } })
    const testUserId = '00000000-0000-0000-0000-000000000001'
    const now = new Date().toISOString()
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString()

    const { data: inserted, error: insertErr } = await supabase
      .from('browser_introspection_requests')
      .insert({
        user_id: testUserId,
        url: 'https://example.com/introspection-durable-smoke',
        task_id: null,
        run_id: null,
        status: 'pending',
        expires_at: expiresAt,
      })
      .select('id')
      .single()

    if (insertErr) {
      throw new Error(`Insert failed: ${insertErr.message}. Introspection durability check requires staging DB.`)
    }
    expect(inserted?.id).toBeDefined()
    const requestId = inserted!.id

    const { data: row, error: selectErr } = await supabase
      .from('browser_introspection_requests')
      .select('id, expires_at')
      .eq('id', requestId)
      .single()

    if (selectErr || !row) {
      await supabase.from('browser_introspection_requests').delete().eq('id', requestId)
      throw new Error(selectErr ? `Select failed: ${selectErr.message}` : 'Row not found after insert')
    }

    expect(row.id).toBe(requestId)
    expect(new Date(row.expires_at).getTime()).toBeGreaterThan(Date.now())

    const { error: deleteErr } = await supabase.from('browser_introspection_requests').delete().eq('id', requestId)
    if (deleteErr) {
      console.warn('Cleanup delete failed:', deleteErr.message)
    }
    expect(deleteErr).toBeNull()
  })
})
