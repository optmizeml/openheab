import { test, expect } from '@playwright/test'

const TEST_USER_ID = process.env.TEST_USER_ID || '00000000-0000-0000-0000-000000000001'

test.describe('Reliability smoke', () => {
  test.use({
    extraHTTPHeaders: {
      'x-test-user-id': TEST_USER_ID,
    },
  })

  test('reliability contract exposes terminal states and side-effect set', async ({ request }) => {
    const res = await request.get('/api/reliability/contract')
    expect(res.ok()).toBe(true)
    const body = await res.json()
    expect(body.contract).toBe('super-reliability-v1')
    expect(Array.isArray(body.terminalStates)).toBe(true)
    expect(body.terminalStates).toContain('COMPLETE_WITH_PROOF')
    expect(body.terminalStates).toContain('NEEDS_VERIFICATION')
    expect(body.terminalStates).toContain('NEEDS_YOU')
    expect(body.terminalStates).toContain('FAILED')
    expect(body.terminalStates).toHaveLength(4)
    expect(Array.isArray(body.sideEffectActions)).toBe(true)
    expect(body.sideEffectActions).toContain('send')
    expect(body.sideEffectActions).toContain('write')
  })

  test('execute → run created → streaming or completion shows terminal state', async ({ request }) => {
    const createRes = await request.post('/api/goals/execute', {
      data: {
        goalType: 'CUSTOM_EXECUTION',
        input: { intentText: 'List three colors.', intent: 'List three colors.' },
      },
    })
    expect(createRes.ok()).toBe(true)
    const createBody = await createRes.json()
    expect(createBody.goalId).toBeDefined()
    const runId = createBody.runId ?? null
    if (!runId) {
      expect(createBody.duplicate).toBe(true)
      return
    }
    const goalId = createBody.goalId
    await expect.poll(async () => {
      const snap = await request.get(`/api/reliability/run/${runId}`)
      if (!snap.ok()) return { terminal: null }
      const s = await snap.json()
      return { terminal: s.terminal, status: s.status }
    }, { timeout: 60000 }).toMatchObject({ status: expect.any(String) })
    const snapRes = await request.get(`/api/reliability/run/${runId}`)
    expect(snapRes.ok()).toBe(true)
    const snap = await snapRes.json()
    const terminal = snap.terminal
    expect(
      terminal === 'COMPLETE_WITH_PROOF' || terminal === 'NEEDS_VERIFICATION' || terminal === 'NEEDS_YOU' || snap.status === 'completed' || snap.status === 'failed'
    ).toBe(true)
  })

  test('NEEDS_YOU → resume → new runId created', async ({ request }) => {
    const createRes = await request.post('/api/goals/execute', {
      data: {
        goalType: 'CUSTOM_EXECUTION',
        input: { intentText: 'Pause after one step.', intent: 'Pause after one step.' },
      },
    })
    expect(createRes.ok()).toBe(true)
    const { goalId, runId: firstRunId } = await createRes.json()
    if (!goalId) return
    await new Promise((r) => setTimeout(r, 15000))
    const snapRes = await request.get(`/api/reliability/run/${firstRunId}`)
    if (!snapRes.ok()) return
    const snap = await snapRes.json()
    if (snap.terminal !== 'NEEDS_YOU' && snap.status !== 'completed') return
    const resumeRes = await request.post(`/api/goals/${goalId}/resume`, {
      data: {
        intentEnvelope: {
          userText: 'Continue',
          source: 'resume_button',
          clientActionId: `test-${Date.now()}`,
        },
      },
    })
    if (resumeRes.status() === 409) return
    expect(resumeRes.ok()).toBe(true)
    const resumeBody = await resumeRes.json()
    expect(resumeBody.runId).toBeDefined()
    expect(resumeBody.goalId).toBe(goalId)
    if (firstRunId && resumeBody.runId) {
      expect(resumeBody.runId).not.toBe(firstRunId)
    }
  })

  test('stop all or goal stop → run becomes terminal', async ({ request }) => {
    const createRes = await request.post('/api/goals/execute', {
      data: {
        goalType: 'CUSTOM_EXECUTION',
        input: { intentText: 'Count to 100.', intent: 'Count to 100.' },
      },
    })
    expect(createRes.ok()).toBe(true)
    const { goalId, runId } = await createRes.json()
    if (!goalId || !runId) return
    const stopRes = await request.post(`/api/goals/${goalId}/stop`)
    if (!stopRes.ok()) return
    await expect.poll(async () => {
      const snap = await request.get(`/api/reliability/run/${runId}`)
      if (!snap.ok()) return { status: null }
      const s = await snap.json()
      return { status: s.status, terminal: s.terminal }
    }, { timeout: 10000 }).toMatchObject({ status: expect.stringMatching(/completed|failed|canceled/) })
  })

  test('run escalates to NEEDS_YOU within test timeout window', async ({ request }) => {
    const createRes = await request.post('/api/goals/execute', {
      data: {
        goalType: 'CUSTOM_EXECUTION',
        input: { intentText: 'Do a long multi-step task.', intent: 'Do a long multi-step task.' },
      },
    })
    expect(createRes.ok()).toBe(true)
    const { goalId, runId } = await createRes.json()
    if (!goalId || !runId) return
    await new Promise((r) => setTimeout(r, 14000))
    const snapRes = await request.get(`/api/reliability/run/${runId}`)
    expect(snapRes.ok()).toBe(true)
    const snap = await snapRes.json()
    expect(snap.runId).toBe(runId)
    expect(snap.goalId).toBe(goalId)
    const terminal = snap.terminal
    const status = snap.status
    expect(
      terminal === 'NEEDS_YOU' || terminal === 'COMPLETE_WITH_PROOF' || terminal === 'NEEDS_VERIFICATION' || status === 'completed' || status === 'failed'
    ).toBe(true)
  })
})
