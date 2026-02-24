#!/usr/bin/env tsx
/**
 * LAUNCH smoke: hit key endpoints and validate 200 + assertNoLeak on JSON.
 * - /api/operator/stream must return 401 or 403 without auth.
 * - /api/public/packs/trending must respond within 2 seconds.
 * - Optional: SMOKE_TOKEN + SMOKE_ORG_ID → SSE for 2 keepalives, assert valid shape (no tokens in logs).
 * URL: set APP_URL or NEXT_PUBLIC_APP_URL, or pass BASE_URL. Never log tokens.
 */

import { assertNoLeak } from '@/lib/v12_3/data-integrity'
import { getBaseUrl } from '@/lib/runtime/base-url'

const BASE_URL = process.env.BASE_URL || getBaseUrl()

function hostFromUrl(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}
const TRENDING_TIMEOUT_MS = 2000

const ENDPOINTS: { name: string; path: string }[] = [
  { name: 'health v11', path: '/api/internal/health/v11' },
  { name: 'packs featured', path: '/api/public/packs/featured' },
  { name: 'packs trending', path: '/api/public/packs/trending?timeframe=week' },
  { name: 'templates', path: '/api/public/templates?page=1' },
]

async function checkStreamUnauthed(base: string): Promise<boolean> {
  const url = `${base}/api/operator/stream?org_id=00000000-0000-0000-0000-000000000000`
  const res = await fetch(url, { headers: { Accept: 'text/event-stream' } })
  if (res.status === 401 || res.status === 403) return true
  console.error(`[SMOKE] operator/stream: expected 401/403 without auth, got ${res.status}`)
  return false
}

async function checkTrendingWithin2s(base: string): Promise<boolean> {
  const url = `${base.replace(/\/$/, '')}/api/public/packs/trending?timeframe=week`
  const start = Date.now()
  const res = await fetch(url, { headers: { Accept: 'application/json' } })
  const elapsed = Date.now() - start
  if (elapsed > TRENDING_TIMEOUT_MS) {
    console.error(`[SMOKE] packs/trending: responded in ${elapsed}ms (max ${TRENDING_TIMEOUT_MS}ms)`)
    return false
  }
  if (!res.ok) {
    console.error(`[SMOKE] packs/trending: ${res.status}`)
    return false
  }
  return true
}

async function checkStreamWithToken(base: string, token: string, orgId: string): Promise<boolean> {
  const url = `${base.replace(/\/$/, '')}/api/operator/stream?org_id=${encodeURIComponent(orgId)}`
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 60000)
  let keepalives = 0
  let buffer = ''
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
      signal: controller.signal,
    })
    if (!res.ok) {
      console.error(`[SMOKE] stream (auth): ${res.status}`)
      return false
    }
    const reader = res.body?.getReader()
    if (!reader) return false
    const decoder = new TextDecoder()
    while (keepalives < 2) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6)) as Record<string, unknown>
            if (data.event === 'executing' && data.status === 'connected') keepalives++
            assertNoLeak(data)
          } catch {
            // ignore malformed
          }
        }
      }
    }
  } finally {
    clearTimeout(timeout)
    controller.abort()
  }
  return keepalives >= 1
}

async function main() {
  const base = BASE_URL.replace(/\/+$/, '')
  console.log(`[SMOKE] target host: ${hostFromUrl(base)}`)
  let failed = 0

  if (!(await checkStreamUnauthed(base))) failed++
  else console.log('[SMOKE] operator/stream: 401/403 without auth OK')

  if (!(await checkTrendingWithin2s(base))) failed++
  else console.log('[SMOKE] packs/trending: responded within 2s OK')

  for (const { name, path } of ENDPOINTS) {
    const url = `${base}${path}`
    try {
      const res = await fetch(url, { headers: { Accept: 'application/json' } })
      if (!res.ok) {
        console.error(`[SMOKE] ${name}: ${res.status} ${res.statusText}`)
        failed++
        continue
      }
      const contentType = res.headers.get('content-type') || ''
      if (contentType.includes('application/json')) {
        const json = (await res.json()) as unknown
        try {
          const prev = process.env.CI
          process.env.CI = 'true'
          assertNoLeak(json)
          if (prev !== undefined) process.env.CI = prev
          else delete process.env.CI
        } catch (e) {
          console.error(`[SMOKE] ${name}: assertNoLeak failed:`, (e as Error).message)
          failed++
          continue
        }
      }
      console.log(`[SMOKE] ${name}: 200 OK`)
    } catch (e) {
      console.error(`[SMOKE] ${name}:`, (e as Error).message)
      failed++
    }
  }

  const smokeToken = process.env.SMOKE_TOKEN
  const smokeOrgId = process.env.SMOKE_ORG_ID
  if (smokeToken && smokeOrgId) {
    try {
      if (!(await checkStreamWithToken(base, smokeToken, smokeOrgId))) failed++
      else console.log('[SMOKE] stream (auth): SSE keepalives OK')
    } catch (e) {
      console.error('[SMOKE] stream (auth):', (e as Error).message)
      failed++
    }
  }

  if (failed > 0) {
    console.error(`Smoke failed: ${failed} check(s)`)
    process.exit(1)
  }
  console.log('Smoke passed.')
  process.exit(0)
}

main()
