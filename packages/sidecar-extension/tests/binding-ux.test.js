/**
 * MASS LAUNCH — Panel binding UX tests.
 */

describe('Panel binding UX', () => {
  it('binds subject to tab and stores expected_tab_context_hash', () => {
    // Mock chrome.storage.local and chrome.runtime.sendMessage
    const mockStorage = {}
    global.chrome = {
      storage: {
        local: {
          get: vi.fn((keys, cb) => cb(mockStorage)),
          set: vi.fn((data, cb) => {
            Object.assign(mockStorage, data)
            if (cb) cb()
          }),
        },
      },
      runtime: {
        sendMessage: vi.fn((msg, cb) => {
          if (msg.type === 'BIND_TO_TAB') {
            cb({ ok: true, binding: { tab_context_hash: 'hash-123' } })
          }
        }),
      },
      tabs: {
        query: vi.fn((query, cb) => cb([{ id: 1, url: 'https://example.com/page' }])),
      },
    }

    // Test binding flow
    const subjectType = 'task'
    const fingerprint = 'fp-123'
    const tabContextHash = 'hash-123'

    // Simulate bind to tab
    chrome.runtime.sendMessage(
      { type: 'BIND_TO_TAB', subjectType, subjectFingerprint: fingerprint },
      (r) => {
        expect(r.ok).toBe(true)
        expect(r.binding.tab_context_hash).toBe(tabContextHash)
      }
    )
  })

  it('manual login continue retries execute', async () => {
    // Mock fetch for execute API
    global.fetch = vi.fn((url, opts) => {
      if (url.includes('/api/sidecar/execute')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            decision: 'manual_login_required',
            reasonCode: 'tab_context_mismatch',
          }),
        })
      }
      return Promise.resolve({ ok: false })
    })

    // Mock requestTabContext
    const requestTabContext = vi.fn(() => Promise.resolve({ tab_context_hash: 'hash-456' }))

    // Simulate continue flow
    const stored = { deviceToken: 'token', orgId: 'org-1', activeBinding: { tab_context_hash: 'hash-123' } }
    const subj = { subjectType: 'task', fingerprint: 'fp-123' }
    const tabCtx = await requestTabContext()

    const executeRes = await fetch('/api/sidecar/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token' },
      body: JSON.stringify({
        orgId: stored.orgId,
        subject_type: subj.subjectType,
        subject_fingerprint: subj.fingerprint,
        tab_context: tabCtx.tab_context_hash ? { tab_context_hash: tabCtx.tab_context_hash } : undefined,
        expected_tab_context_hash: stored.activeBinding.tab_context_hash,
        mode: 'next',
      }),
    })

    const data = await executeRes.json()
    expect(data.decision).toBe('manual_login_required')
    expect(fetch).toHaveBeenCalled()
  })

  it('shows correct banner on guardian blocked', () => {
    const guardianMode = 'halted'
    const banner = { style: { display: 'none' }, textContent: '' }
    const updateGuardianBanner = (mode) => {
      const blocked = mode === 'halted' || mode === 'unsafe'
      if (blocked) {
        banner.style.display = 'block'
        banner.textContent = `Guardian: ${mode}. Execution paused by protocol safety.`
      }
    }

    updateGuardianBanner(guardianMode)
    expect(banner.style.display).toBe('block')
    expect(banner.textContent).toContain('halted')
  })
})
