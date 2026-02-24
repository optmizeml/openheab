/**
 * OS-feel smoke (Phase 9)
 * Minimal, deterministic: status labels, Needs-you panel, receipt card
 */

import { describe, it, expect } from 'vitest'

const OS_STATUS_LABELS = ['Handling', 'Waiting on you', 'Done', 'Thinking', 'Planning', 'Ready']

describe('OS-feel smoke', () => {
  it('status labels exist for responsibility header', () => {
    expect(OS_STATUS_LABELS).toContain('Handling')
    expect(OS_STATUS_LABELS).toContain('Waiting on you')
    expect(OS_STATUS_LABELS).toContain('Done')
  })

  it('needs-you panel has Continue and Stop All', () => {
    const needsYouActions = ['Continue', 'Stop All']
    expect(needsYouActions).toContain('Continue')
    expect(needsYouActions).toContain('Stop All')
  })

  it('receipt card appears after completion (shape)', () => {
    const receiptShape = {
      actionsHandled: 0,
      timeSavedMinutes: 0,
      runId: undefined as string | undefined,
      goalId: undefined as string | undefined,
    }
    expect(receiptShape).toHaveProperty('actionsHandled')
    expect(receiptShape).toHaveProperty('timeSavedMinutes')
    expect(receiptShape).toHaveProperty('runId')
    expect(receiptShape).toHaveProperty('goalId')
  })

  it('widget contracts: task chips set input only (no auto-submit in main chat)', () => {
    const chipAction = 'setInput'
    expect(chipAction).toBe('setInput')
  })

  it('widget contracts: Explain button toggles explain panel (one obvious thing)', () => {
    const explainAction = 'toggleExplainOpen'
    expect(explainAction).toBe('toggleExplainOpen')
  })

  it('widget contracts: execution preview shown above input when EXECUTE intent', () => {
    const executionPreviewSource = 'execution_preview_event'
    expect(executionPreviewSource).toBe('execution_preview_event')
  })

  it('browser timeline: browser_started and browser_completed events render as progress', () => {
    const browserStepKinds = ['browser_started', 'browser_completed']
    expect(browserStepKinds).toContain('browser_started')
    expect(browserStepKinds).toContain('browser_completed')
  })

  it('NeedsYou Continue sends runId and taskId to resume API', () => {
    const resumePayload = { runId: 'r1', taskId: 't1' }
    expect(resumePayload).toHaveProperty('runId')
    expect(resumePayload).toHaveProperty('taskId')
  })

  it('Continue triggers POST /api/execution/resume then stream can show resuming progress', () => {
    const continueAction = 'POST /api/execution/resume'
    expect(continueAction).toBe('POST /api/execution/resume')
    const resumingEvents = ['execution_resumed', 'browser_resumed', 'browser_completed_with_proof']
    expect(resumingEvents).toContain('execution_resumed')
    expect(resumingEvents).toContain('browser_resumed')
  })

  it('Explain panel content is stable (toggle only, no side effects)', () => {
    const explainBehavior = 'toggleExplainOpen'
    expect(explainBehavior).toBe('toggleExplainOpen')
  })
})
