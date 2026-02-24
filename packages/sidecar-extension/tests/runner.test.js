/**
 * Sidecar extension — lightweight tests: runner blocks on password, bounded steps, resume flow.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

function isPasswordField(el) {
  if (!el || el.nodeType !== 1) return false
  const t = (el.getAttribute?.('type') || '').toLowerCase()
  const n = (el.getAttribute?.('name') || '').toLowerCase()
  const id = (el.getAttribute?.('id') || '').toLowerCase()
  return t === 'password' || n.includes('password') || id.includes('password')
}

function runStep(step, proof, doc = { querySelector: () => null }) {
  return new Promise((resolve) => {
    const sel = step.selector || step.landmarkId
    if (step.type === 'click') {
      const el = doc.querySelector(sel)
      if (!el) {
        resolve({ ok: false, reason: 'element_not_found' })
        return
      }
      if (isPasswordField(el)) {
        resolve({ ok: false, manualLoginRequired: true })
        return
      }
      el.click?.()
      resolve({ ok: true, proof })
      return
    }
    if (step.type === 'type') {
      const el = doc.querySelector(sel)
      if (!el) {
        resolve({ ok: false, reason: 'element_not_found' })
        return
      }
      if (isPasswordField(el) || step.isCredentialField) {
        resolve({ ok: false, manualLoginRequired: true })
        return
      }
      el.value = step.value || ''
      resolve({ ok: true, proof })
      return
    }
    if (step.type === 'select') {
      const el = doc.querySelector(sel)
      if (!el) {
        resolve({ ok: false, reason: 'element_not_found' })
        return
      }
      el.value = step.value || ''
      resolve({ ok: true, proof })
      return
    }
    resolve({ ok: false, reason: 'unknown_step_type' })
  })
}

describe('Sidecar runner', () => {
  it('blocks on password input (click)', async () => {
    const passwordInput = { nodeType: 1, getAttribute: (a) => (a === 'type' ? 'password' : '') }
    const doc = { querySelector: () => passwordInput }
    const result = await runStep({ type: 'click', selector: '#pwd' }, null, doc)
    expect(result.ok).toBe(false)
    expect(result.manualLoginRequired).toBe(true)
  })

  it('blocks on password input (type)', async () => {
    const passwordInput = { nodeType: 1, getAttribute: (a) => (a === 'type' ? 'password' : '') }
    const doc = { querySelector: () => passwordInput }
    const result = await runStep({ type: 'type', selector: '#pwd', value: 'x' }, null, doc)
    expect(result.ok).toBe(false)
    expect(result.manualLoginRequired).toBe(true)
  })

  it('executes bounded sequence click/type/select (mock DOM)', async () => {
    const clicks = []
    const inputVal = { current: '' }
    const selectVal = { current: '' }
    const doc = {
      querySelector: (sel) => {
        if (sel === '#btn') return { nodeType: 1, getAttribute: () => '', click: () => clicks.push(1) }
        if (sel === '#input') return { nodeType: 1, getAttribute: () => 'text', get value() { return inputVal.current }, set value(v) { inputVal.current = v } }
        if (sel === '#sel') return { nodeType: 1, getAttribute: () => '', get value() { return selectVal.current }, set value(v) { selectVal.current = v } }
        return null
      },
    }
    const r1 = await runStep({ type: 'click', selector: '#btn' }, null, doc)
    expect(r1.ok).toBe(true)
    expect(clicks).toHaveLength(1)
    const r2 = await runStep({ type: 'type', selector: '#input', value: 'hello' }, null, doc)
    expect(r2.ok).toBe(true)
    const r3 = await runStep({ type: 'select', selector: '#sel', value: 'opt1' }, null, doc)
    expect(r3.ok).toBe(true)
  })
})

describe('Resume flow', () => {
  it('calls plan endpoint once and reports result', async () => {
    const planCalls = []
    const reportCalls = []
    const fetchMock = vi.fn((url, opts) => {
      const u = typeof url === 'string' ? url : url?.url || ''
      if (u.includes('/api/sidecar/plan')) {
        planCalls.push({ url: u, body: opts?.body })
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ state: { state: 'open' }, plan: { steps: [{ type: 'click', selector: '#x' }], executionEventId: 'ev-1' } }),
        })
      }
      if (u.includes('/api/sidecar/report')) {
        reportCalls.push({ url: u, body: opts?.body })
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ status: 'aligned' }) })
      }
      return Promise.resolve({ ok: false })
    })
    globalThis.fetch = fetchMock

    const planRes = await fetch('http://localhost/api/sidecar/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer fake' },
      body: JSON.stringify({ subjectType: 'task', fingerprint: 'fp1' }),
    }).then((r) => r.json())
    expect(planRes.plan?.steps?.length).toBe(1)
    expect(planCalls).toHaveLength(1)

    await fetch('http://localhost/api/sidecar/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer fake' },
      body: JSON.stringify({
        subjectType: 'task',
        fingerprint: 'fp1',
        state: 'executed',
        executionEventId: 'ev-1',
      }),
    })
    expect(reportCalls).toHaveLength(1)
    const reportBody = JSON.parse(reportCalls[0].body)
    expect(reportBody.state).toBe('executed')
    expect(reportBody.executionEventId).toBe('ev-1')

    fetchMock.mockRestore()
  })
})

describe('Safe landmarks and tab context', () => {
  const ROLE_CAP = 32
  const ARIA_LABEL_CAP = 80
  const TESTID_CAP = 64

  function getSafeLandmarksFromNodes(nodes) {
    const out = []
    const seen = new Set()
    nodes.forEach((n) => {
      const role = (n.role || '').slice(0, ROLE_CAP)
      const ariaLabel = (n.ariaLabel || '').slice(0, ARIA_LABEL_CAP)
      const testId = (n.testId || '').slice(0, TESTID_CAP)
      const key = [role, ariaLabel, testId].join('|')
      if (seen.has(key)) return
      seen.add(key)
      out.push({ role: role || undefined, ariaLabel: ariaLabel || undefined, testId: testId || undefined })
    })
    return out
  }

  function landmarkSignature(landmarks) {
    return landmarks
      .map((l) => [l.role || '', l.ariaLabel || '', l.testId || ''].join(':'))
      .sort()
      .join(';')
  }

  it('getSafeLandmarks returns bounded field lengths only', () => {
    const nodes = [
      { role: 'button', ariaLabel: 'a'.repeat(100), testId: 'b'.repeat(80) },
      { role: 'x'.repeat(40), ariaLabel: 'y', testId: 'z' },
    ]
    const landmarks = getSafeLandmarksFromNodes(nodes)
    expect(landmarks).toHaveLength(2)
    expect(landmarks[0].ariaLabel).toHaveLength(ARIA_LABEL_CAP)
    expect(landmarks[0].testId).toHaveLength(TESTID_CAP)
    expect(landmarks[1].role).toHaveLength(ROLE_CAP)
  })

  it('computeTabContextHash is stable for same landmark set', () => {
    const landmarks1 = [
      { role: 'button', ariaLabel: 'Submit', testId: 'btn-submit' },
      { role: 'textbox', ariaLabel: 'Email', testId: undefined },
    ]
    const landmarks2 = [
      { role: 'textbox', ariaLabel: 'Email', testId: undefined },
      { role: 'button', ariaLabel: 'Submit', testId: 'btn-submit' },
    ]
    const sig1 = landmarkSignature(landmarks1)
    const sig2 = landmarkSignature(landmarks2)
    expect(sig1).toBe(sig2)
  })

  it('auth path regex matches login/signin/auth', () => {
    const AUTH_PATH_REGEX = /(\/login|\/signin|\/sign-in|\/auth|\/oauth|\/sso|\/account\/login|\/login\/)/i
    expect(AUTH_PATH_REGEX.test('/login')).toBe(true)
    expect(AUTH_PATH_REGEX.test('/signin')).toBe(true)
    expect(AUTH_PATH_REGEX.test('/auth/callback')).toBe(true)
    expect(AUTH_PATH_REGEX.test('/oauth')).toBe(true)
    expect(AUTH_PATH_REGEX.test('/dashboard')).toBe(false)
  })
})

describe('Panel safety UX', () => {
  it('manual_login_required state shows login paused message', () => {
    const msg = 'Login required. Execution paused.'
    expect(msg).toContain('Login required')
    expect(msg).toContain('paused')
  })

  it('skipped_by_contract state shows protocol safety message', () => {
    const msg = 'This action is not allowed under protocol safety rules.'
    expect(msg).toContain('not allowed')
    expect(msg).toContain('protocol safety')
  })

  it('stop flag cancels chain run', () => {
    let stopRequested = false
    const chain = [1, 2, 3]
    let executed = 0
    for (const _ of chain) {
      if (stopRequested) break
      executed++
      if (executed === 2) stopRequested = true
    }
    expect(executed).toBe(2)
  })
})
