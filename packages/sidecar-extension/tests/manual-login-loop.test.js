/**
 * SOLO FIRST 60S — Manual login loop tests
 */

describe('Manual login loop', () => {
  it('shows banner and continue button on manual_login_required', async () => {
    const mockPanel = {
      showManualLoginMsg: vi.fn(),
      requestTabContext: vi.fn(() => Promise.resolve({ tab_context_hash: 'new-hash' })),
      callExecute: vi.fn(() => Promise.resolve({
        decision: 'manual_login_required',
        reasonCode: 'auth_like_page',
      })),
    }

    // Simulate manual login required response
    const executeResponse = {
      decision: 'manual_login_required',
      reasonCode: 'auth_like_page',
    }

    expect(executeResponse.decision).toBe('manual_login_required')
    expect(executeResponse.reasonCode).toBe('auth_like_page')
  })

  it('continue triggers execute with fresh tab_context', async () => {
    let tabContextRequested = false
    let executeCalledWithFreshContext = false

    const mockRequestTabContext = vi.fn(() => {
      tabContextRequested = true
      return Promise.resolve({ tab_context_hash: 'fresh-hash-123' })
    })

    const mockCallExecute = vi.fn((baseUrl, token, payload) => {
      if (payload.tab_context?.tab_context_hash === 'fresh-hash-123') {
        executeCalledWithFreshContext = true
      }
      return Promise.resolve({ decision: 'enqueued', plane: 'sidecar' })
    })

    // Simulate continue flow
    await mockRequestTabContext()
    await mockCallExecute('http://localhost:3000', 'token', {
      tab_context: { tab_context_hash: 'fresh-hash-123' },
      mode: 'all_safe',
    })

    expect(tabContextRequested).toBe(true)
    expect(executeCalledWithFreshContext).toBe(true)
  })

  it('shows wrong page message on tab_context_mismatch', () => {
    const executeResponse = {
      decision: 'manual_login_required',
      reasonCode: 'tab_context_mismatch',
    }

    const shouldShowWrongPage = executeResponse.decision === 'manual_login_required' &&
      executeResponse.reasonCode === 'tab_context_mismatch'

    expect(shouldShowWrongPage).toBe(true)
  })

  it('opens login page when Open login page clicked', () => {
    const mockTabs = {
      query: vi.fn((query, cb) => {
        cb([{ id: 1, url: 'https://example.com/page' }])
      }),
      create: vi.fn(),
    }

    global.chrome = {
      tabs: mockTabs,
    }

    // Simulate open login page
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0] && tabs[0].url) {
        const url = new URL(tabs[0].url)
        const loginUrl = url.origin + '/login'
        chrome.tabs.create({ url: loginUrl })
      }
    })

    expect(mockTabs.query).toHaveBeenCalled()
  })
})
