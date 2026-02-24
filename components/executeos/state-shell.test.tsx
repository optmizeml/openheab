/**
 * Rendering test: StateShell always renders for every ui.status.
 */

import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import { StateShell } from './state-shell'
import type { UIModel } from '@/lib/executeos/ui-model'

const mockHandlers = {
  onApprove: async () => {},
  onContinue: async () => {},
  onClarify: async () => {},
  onStop: () => {},
  onRetryStream: () => {},
  onEditRequest: () => {},
}

describe('StateShell Rendering Invariants', () => {
  it('renders for IDLE status', () => {
    const model: UIModel = {
      status: 'IDLE',
      title: 'Ready',
      primaryAction: { action: 'NONE', label: '' },
      secondaryAction: null,
      anchor: 'idle',
    }

    const { container } = render(<StateShell uiModel={model} {...mockHandlers} />)
    expect(container.firstChild).toBeTruthy()
  })

  it('renders for PLANNING status', () => {
    const model: UIModel = {
      status: 'PLANNING',
      title: 'Planning',
      subtitle: 'Handling…',
      primaryAction: { action: 'NONE', label: '' },
      secondaryAction: { action: 'NONE', label: '' },
      anchor: 'planning',
    }

    const { container } = render(<StateShell uiModel={model} {...mockHandlers} />)
    expect(container.firstChild).toBeTruthy()
  })

  it('renders for EXECUTING status', () => {
    const model: UIModel = {
      status: 'EXECUTING',
      title: 'Executing',
      subtitle: 'Working…',
      primaryAction: { action: 'NONE', label: '' },
      secondaryAction: { action: 'STOP', label: 'Stop All', payload: {} },
      anchor: 'executing',
    }

    const { container } = render(<StateShell uiModel={model} {...mockHandlers} />)
    expect(container.firstChild).toBeTruthy()
  })

  it('renders for NEEDS_YOU status', () => {
    const model: UIModel = {
      status: 'NEEDS_YOU',
      title: 'Action Required',
      subtitle: 'Please complete the step',
      reason: 'pair_browser',
      instructions: ['Pair your browser'],
      runId: 'run1',
      goalId: 'goal1',
      primaryAction: { action: 'CONTINUE', label: 'Continue', payload: { runId: 'run1', goalId: 'goal1' } },
      secondaryAction: { action: 'STOP', label: 'Stop All', payload: {} },
      anchor: 'needs_you_pair_browser',
    }

    const { container } = render(<StateShell uiModel={model} {...mockHandlers} />)
    expect(container.firstChild).toBeTruthy()
  })

  it('renders for APPROVAL_REQUIRED status', () => {
    const model: UIModel = {
      status: 'APPROVAL_REQUIRED',
      title: 'Approval Required',
      subtitle: 'Approve to execute this plan.',
      message: 'Approve to execute this plan.',
      primaryAction: { action: 'APPROVE', label: 'Approve & Execute', payload: {} },
      secondaryAction: { action: 'EDIT_REQUEST', label: 'Edit request', payload: {} },
      anchor: 'approval_required',
    }

    const { container } = render(<StateShell uiModel={model} {...mockHandlers} />)
    expect(container.firstChild).toBeTruthy()
  })

  it('renders for CLARIFY_INTENT status', () => {
    const model: UIModel = {
      status: 'CLARIFY_INTENT',
      title: 'Clarification Needed',
      subtitle: "Plan doesn't match your request.",
      message: "Plan doesn't match your request.",
      planMismatch: {
        goalId: 'goal1',
        runId: 'run1',
        alignment: { aligned: false, suggestion: 'Pick an option' },
        intentText: 'Test',
        options: [{ id: 'opt1', intentText: 'Option 1' }],
      },
      primaryAction: { action: 'CLARIFY', label: 'Use option', payload: {} },
      secondaryAction: { action: 'EDIT_REQUEST', label: 'Edit request', payload: {} },
      anchor: 'clarify_intent',
    }

    const { container } = render(<StateShell uiModel={model} {...mockHandlers} />)
    expect(container.firstChild).toBeTruthy()
  })

  it('renders for COMPLETED status', () => {
    const model: UIModel = {
      status: 'COMPLETED',
      title: 'Completed',
      subtitle: 'Done.',
      message: 'Done.',
      terminalSnapshot: {
        runId: 'run1',
        goalId: 'goal1',
        terminal: 'COMPLETE',
      },
      primaryAction: { action: 'NONE', label: '' },
      secondaryAction: { action: 'NONE', label: '' },
      anchor: 'completed',
    }

    const { container } = render(<StateShell uiModel={model} {...mockHandlers} />)
    expect(container.firstChild).toBeTruthy()
  })

  it('renders for ERROR status', () => {
    const model: UIModel = {
      status: 'ERROR',
      title: 'Error',
      subtitle: 'Something went wrong',
      message: 'Something went wrong',
      userSafe: true,
      primaryAction: { action: 'RETRY_STREAM', label: 'Retry', payload: {} },
      secondaryAction: { action: 'NONE', label: 'Export trace', payload: {} },
      anchor: 'error',
    }

    const { container } = render(<StateShell uiModel={model} {...mockHandlers} />)
    expect(container.firstChild).toBeTruthy()
  })

  it('renders for OFFLINE status', () => {
    const model: UIModel = {
      status: 'OFFLINE',
      title: 'Connection Lost',
      subtitle: "We're reconnecting to the operator",
      message: "We're reconnecting to the operator",
      primaryAction: { action: 'RETRY_STREAM', label: 'Retry', payload: {} },
      secondaryAction: { action: 'STOP', label: 'Cancel attempt', payload: {} },
      anchor: 'offline',
    }

    const { container } = render(<StateShell uiModel={model} {...mockHandlers} />)
    expect(container.firstChild).toBeTruthy()
  })

  it('renders for RECOVERING status', () => {
    const model: UIModel = {
      status: 'RECOVERING',
      title: 'Reconnecting',
      subtitle: "We're reconnecting to the operator",
      message: "We're reconnecting to the operator",
      primaryAction: { action: 'RETRY_STREAM', label: 'Retry', payload: {} },
      secondaryAction: { action: 'STOP', label: 'Cancel attempt', payload: {} },
      anchor: 'recovering',
      recoveryOptions: [
        { label: 'Retry', action: 'RETRY_STREAM', payload: {} },
        { label: 'Cancel attempt', action: 'STOP', payload: {} },
      ],
    }

    const { container } = render(<StateShell uiModel={model} {...mockHandlers} />)
    expect(container.firstChild).toBeTruthy()
  })

  it('never returns null for any status', () => {
    const statuses: UIModel['status'][] = [
      'IDLE',
      'PLANNING',
      'EXECUTING',
      'VERIFYING',
      'NEEDS_YOU',
      'APPROVAL_REQUIRED',
      'CLARIFY_INTENT',
      'COMPLETED',
      'ERROR',
      'OFFLINE',
      'RECOVERING',
    ]

    statuses.forEach((status) => {
      const model: UIModel = {
        status,
        title: 'Test',
        primaryAction: { action: 'NONE', label: '' },
        secondaryAction: null,
        anchor: 'test',
      } as UIModel

      const { container } = render(<StateShell uiModel={model} {...mockHandlers} />)
      expect(container.firstChild).toBeTruthy()
    })
  })
})
