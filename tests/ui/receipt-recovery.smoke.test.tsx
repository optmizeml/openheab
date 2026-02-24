/**
 * Receipt + Recovery smoke: ERROR/NEEDS_YOU show recoverySteps and suggestedNextAction; deriveUiState attaches them automatically.
 * @vitest-environment jsdom
 */

import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { deriveUiState } from '@/lib/executeos/ui-state'
import { OsPanel } from '@/components/executeos/os-panel'

describe('Receipt recovery smoke', () => {
  const noop = vi.fn().mockResolvedValue(undefined)

  it('deriveUiState ERROR attaches recoverySteps and suggestedNextAction automatically', () => {
    const state = deriveUiState({
      events: [
        { kind: 'execution_started', data: { runId: 'r1' } },
        { kind: 'execution_completed', data: {} },
        { kind: 'error', data: { message: 'Selector not found' } },
      ],
      goal: { id: 'g1' },
      preference: 'execute',
      runId: 'r1',
    })
    expect(state.status).toBe('ERROR')
    if (state.status === 'ERROR') {
      expect(state.recoverySteps).toBeDefined()
      expect(state.recoverySteps!.length).toBeGreaterThan(0)
      expect(state.suggestedNextAction).toBeDefined()
      expect(state.suggestedNextAction!.label).toBe('Retry')
      expect(state.primaryCta.label).toBe('Retry')
    }
  })

  it('deriveUiState NEEDS_YOU attaches recoverySteps and suggestedNextAction automatically', () => {
    const state = deriveUiState({
      events: [
        { kind: 'step_contract', data: { contract: { failureRecovery: 'Pair your browser.', requiredProof: [] } } },
      ],
      goal: null,
      preference: 'execute',
      needsYou: { reason: 'introspection_pending', instructions: ['Open the page.'], runId: 'r1', goalId: 'g1' },
    })
    expect(state.status).toBe('NEEDS_YOU')
    if (state.status === 'NEEDS_YOU') {
      expect(state.recoverySteps).toBeDefined()
      expect(state.recoverySteps!.length).toBeGreaterThan(0)
      expect(state.primaryCta.label).toBe('Continue')
    }
  })

  it('OsPanel ERROR Export trace click calls onExportTrace with goalId', async () => {
    const onExportTrace = vi.fn()
    const errorState = {
      status: 'ERROR' as const,
      message: 'Failed',
      userSafe: true,
      primaryCta: { action: 'RETRY_STREAM' as const, label: 'Retry', payload: { goalId: 'g1', runId: 'r1' } },
      secondaryCta: { action: 'NONE' as const, label: 'Export trace', payload: { goalId: 'g1', runId: 'r1' } },
      goalId: 'g1',
      runId: 'r1',
    }
    render(
      <OsPanel
        uiState={errorState}
        onApprove={noop}
        onContinue={noop}
        onClarify={noop}
        onStop={noop}
        onRetryStream={noop}
        onEditRequest={noop}
        onExportTrace={onExportTrace}
      />
    )
    const exportBtn = screen.getByTestId('export-trace-cta')
    expect(exportBtn).toBeInTheDocument()
    exportBtn.click()
    expect(onExportTrace).toHaveBeenCalledWith('g1', 'r1')
  })

  it('OsPanel NEEDS_YOU renders recovery steps and primary CTA', () => {
    const needsYouState = {
      status: 'NEEDS_YOU' as const,
      reason: 'CAPTCHA',
      instructions: ['Complete the captcha'],
      runId: 'r1',
      goalId: 'g1',
      primaryCta: { action: 'CONTINUE' as const, label: 'Continue', payload: { runId: 'r1', goalId: 'g1' } },
      secondaryCta: { action: 'STOP' as const, label: 'Stop All', payload: {} },
      recoverySteps: ['Complete the captcha.', 'Click Continue when done.'],
    }
    render(
      <OsPanel
        uiState={needsYouState}
        onApprove={noop}
        onContinue={noop}
        onClarify={noop}
        onStop={noop}
        onRetryStream={noop}
        onEditRequest={noop}
      />
    )
    // Contract: one-sentence instruction + one primary CTA; assert semantics (Complete + Continue)
    expect(screen.getByText(/Complete/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Continue/ })).toBeInTheDocument()
  })

  it('ERROR state shows recovery steps and one primary CTA', () => {
    const errorState = {
      status: 'ERROR' as const,
      message: 'Step failed: selector not found',
      userSafe: true,
      primaryCta: { action: 'RETRY_STREAM' as const, label: 'Retry', payload: { goalId: 'g1', runId: 'r1' } },
      secondaryCta: { action: 'NONE' as const, label: 'Export trace', payload: {} },
      recoverySteps: ['Pair your browser in Settings.', 'Open the page and click Continue.'],
      suggestedNextAction: { label: 'Retry', action: 'retry' },
    }

    render(
      <OsPanel
        uiState={errorState}
        onApprove={noop}
        onContinue={noop}
        onClarify={noop}
        onStop={noop}
        onRetryStream={noop}
        onEditRequest={noop}
      />
    )

    expect(screen.getByText('Step failed: selector not found')).toBeInTheDocument()
    const list = screen.getByTestId('error-recovery-steps')
    expect(list).toBeInTheDocument()
    expect(list.querySelectorAll('li')).toHaveLength(2)
    const primaryCta = screen.getByTestId('error-primary-cta')
    expect(primaryCta).toBeInTheDocument()
    expect(primaryCta).toHaveTextContent('Retry')
  })

  it('COMPLETED state with terminalSnapshot shows receipt summary and proof anchors', () => {
    const completedState = deriveUiState({
      events: [
        { kind: 'execution_started', data: { runId: 'r1' } },
        { kind: 'proof', data: { type: 'url', url: 'https://example.com/done' } },
        { kind: 'execution_completed', data: { receiptSummary: 'Sent email to Jane.', proofAnchorCount: 1 } },
      ],
      goal: { id: 'g1' },
      preference: 'execute',
      runId: 'r1',
      terminalSnapshot: {
        goalId: 'g1',
        runId: 'r1',
        terminal: 'COMPLETE_WITH_PROOF',
        receiptSummary: 'Sent email to Jane.',
        proofAnchorCount: 1,
        proofAnchors: [{ type: 'messageId', description: 'Gmail message ID' }],
      },
    })
    expect(completedState.status).toBe('COMPLETED')
    if (completedState.status === 'COMPLETED') {
      expect(completedState.terminalSnapshot?.receiptSummary).toBeDefined()
      expect(completedState.terminalSnapshot?.proofAnchors).toBeDefined()
      expect(completedState.terminalSnapshot!.proofAnchors!.length).toBeGreaterThan(0)
    }
  })

  it('ERROR with no recovery steps still shows message and single primary CTA when runId available', () => {
    const errorState = {
      status: 'ERROR' as const,
      message: 'Something went wrong',
      userSafe: true,
      primaryCta: { action: 'RETRY_STREAM' as const, label: 'Retry', payload: { goalId: 'g1', runId: 'r1' } },
      secondaryCta: { action: 'NONE' as const, label: 'Export trace', payload: {} },
      runId: 'r1',
      goalId: 'g1',
    }

    render(
      <OsPanel
        uiState={errorState}
        onApprove={noop}
        onContinue={noop}
        onClarify={noop}
        onStop={noop}
        onRetryStream={noop}
        onEditRequest={noop}
      />
    )

    expect(screen.getByTestId('error-recovery-steps')).toBeInTheDocument()
    const primaryCta = screen.getByTestId('error-primary-cta')
    expect(primaryCta).toHaveTextContent('Retry')
    expect(screen.getAllByText(/something went wrong/i).length).toBeGreaterThanOrEqual(1)
  })
})
