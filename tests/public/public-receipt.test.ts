/**
 * GET /api/public/receipt/[receiptHash]: 404 when not found, payload shape when found
 */

import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/public-receipt', () => ({
  getPublicReceiptPayload: vi.fn(),
}))

describe('GET /api/public/receipt/[receiptHash]', () => {
  it('returns 404 when receipt not found', async () => {
    const { getPublicReceiptPayload } = await import('@/lib/public-receipt')
    vi.mocked(getPublicReceiptPayload).mockResolvedValue({
      found: false,
      message: 'Execution event not found',
    })
    const route = (await import('@/app/api/public/receipt/[receiptHash]/route')).GET
    const req = new Request('http://x/api/public/receipt/unknown')
    const res = await route(req, { params: Promise.resolve({ receiptHash: 'unknown' }) })
    expect(res.status).toBe(404)
  })

  it('returns 200 with state and verify_event_url when found', async () => {
    const { getPublicReceiptPayload } = await import('@/lib/public-receipt')
    vi.mocked(getPublicReceiptPayload).mockResolvedValue({
      found: true,
      type: 'execution_event',
      state: { finality: 'firm', canonical: true, reliance: 'advisory' },
      execution_event_id: '20240207-120000-ABCD',
      verify_event_url: '/verify/event/20240207-120000-ABCD',
      signature_valid: true,
    })
    const route = (await import('@/app/api/public/receipt/[receiptHash]/route')).GET
    const req = new Request('http://x/api/public/receipt/20240207-120000-ABCD')
    const res = await route(req, { params: Promise.resolve({ receiptHash: '20240207-120000-ABCD' }) })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.found).toBe(true)
    expect(body.state?.finality).toBe('firm')
    expect(body.verify_event_url).toBeDefined()
    expect(res.headers.get('Cache-Control')).toContain('max-age=300')
  })
})
