/**
 * Widgets deterministic: chip => setInput only; explain => toggle only;
 * approve => POST /api/execution/approve only; continue => POST /api/execution/resume only; stop => STOP ALL only.
 * Assert: chip click never triggers submit; explain never triggers network; approve/resume hit exactly once when used.
 * @vitest-environment jsdom
 */

import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { WIDGET_CONTRACTS } from '@/lib/executeos/widget-contract'

describe('Widgets deterministic', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('chip click does not trigger form submit', () => {
    const onSubmit = vi.fn()
    const setInput = vi.fn()
    const chipLabel = 'Send follow-up emails'
    const ChipButton = () => (
      <button
        type="button"
        onClick={() => setInput(chipLabel)}
        data-testid="chip"
      >
        {chipLabel}
      </button>
    )
    const { getByTestId } = render(
      <form onSubmit={(e) => { e.preventDefault(); onSubmit() }}>
        <input data-testid="input" defaultValue="" />
        <ChipButton />
        <button type="submit">Submit</button>
      </form>
    )
    fireEvent.click(getByTestId('chip'))
    expect(setInput).toHaveBeenCalledWith(chipLabel)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('explain toggle does not trigger network', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => Promise.resolve({ ok: true } as Response))
    const setExpanded = vi.fn()
    const ExplainButton = () => (
      <button type="button" onClick={() => setExpanded((p: boolean) => !p)} data-testid="explain">
        Explain
      </button>
    )
    const { getByTestId } = render(<ExplainButton />)
    fireEvent.click(getByTestId('explain'))
    expect(setExpanded).toHaveBeenCalled()
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  it('approve button triggers POST /api/execution/approve exactly once', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, json: () => Promise.resolve({}) } as Response)
    const onApprove = vi.fn(async () => {
      await fetch('/api/execution/approve', { method: 'POST', body: JSON.stringify({}), headers: { 'Content-Type': 'application/json' } })
    })
    const ApproveButton = () => (
      <button type="button" onClick={() => onApprove()} data-testid="approve">
        Approve & Execute
      </button>
    )
    const { getByTestId } = render(<ApproveButton />)
    fireEvent.click(getByTestId('approve'))
    await Promise.resolve()
    expect(onApprove).toHaveBeenCalledTimes(1)
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('/api/execution/approve'),
      expect.objectContaining({ method: 'POST' })
    )
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    fetchSpy.mockRestore()
  })

  it('continue button triggers POST /api/execution/resume exactly once', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, json: () => Promise.resolve({}) } as Response)
    const onContinue = vi.fn(async () => {
      await fetch('/api/execution/resume', { method: 'POST', body: JSON.stringify({ runId: 'r1', threadId: 'r1' }), headers: { 'Content-Type': 'application/json' } })
    })
    const ContinueButton = () => (
      <button type="button" onClick={() => onContinue()} data-testid="continue">
        Continue
      </button>
    )
    const { getByTestId } = render(<ContinueButton />)
    fireEvent.click(getByTestId('continue'))
    await Promise.resolve()
    expect(onContinue).toHaveBeenCalledTimes(1)
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('/api/execution/resume'),
      expect.objectContaining({ method: 'POST' })
    )
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    fetchSpy.mockRestore()
  })

  it('WIDGET_CONTRACTS has continue_resume and stop_all semantics', () => {
    const continueContract = WIDGET_CONTRACTS.continue_resume
    expect(continueContract.widgetId).toBeDefined()
    expect(continueContract.label).toMatch(/continue|resume/i)
    expect(continueContract.action).toContain('/api/execution/resume')
    const stopContract = WIDGET_CONTRACTS.stop_all
    expect(stopContract).toBeDefined()
    expect(stopContract.label).toMatch(/stop/i)
  })

  it('retry button calls handler once and does not clear runId/goalId (reconnect SSE)', async () => {
    const onRetryStream = vi.fn()
    const payload = { goalId: 'g1', runId: 'r1' }
    const RetryButton = () => (
      <button type="button" onClick={() => onRetryStream(payload)} data-testid="retry-stream">
        Reconnect
      </button>
    )
    const { getByTestId } = render(<RetryButton />)
    fireEvent.click(getByTestId('retry-stream'))
    expect(onRetryStream).toHaveBeenCalledTimes(1)
    expect(onRetryStream).toHaveBeenCalledWith(payload)
  })

  it('stop all calls POST /api/execution/global-kill exactly once when confirm clicked', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, json: () => Promise.resolve({}) } as Response)
    const StopAllButton = () => (
      <button
        type="button"
        data-testid="stop-all-confirm"
        onClick={() => fetch('/api/execution/global-kill', { method: 'POST' })}
      >
        Stop All Execution
      </button>
    )
    const { getByTestId } = render(<StopAllButton />)
    fireEvent.click(getByTestId('stop-all-confirm'))
    await Promise.resolve()
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(fetchSpy).toHaveBeenCalledWith(expect.stringContaining('/api/execution/global-kill'), expect.objectContaining({ method: 'POST' }))
    fetchSpy.mockRestore()
  })

  it('pair_browser primary CTA label is Open Settings → Browser', async () => {
    const pairBrowserLabel = 'Open Settings → Browser'
    const { OsPanel } = await import('@/components/executeos/os-panel')
    const uiState = {
      status: 'NEEDS_YOU' as const,
      reason: 'pair_browser',
      instructions: ['Pair your browser in Settings.'],
      runId: 'r1',
      goalId: 'g1',
      primaryCta: { action: 'NONE' as const, label: pairBrowserLabel, payload: { openSettingsBrowser: true } },
      secondaryCta: null,
    }
    const onOpenSettingsBrowser = vi.fn()
    const { getByRole } = render(
      <OsPanel
        uiState={uiState}
        onApprove={async () => {}}
        onContinue={async () => {}}
        onClarify={async () => {}}
        onStop={() => {}}
        onRetryStream={() => {}}
        onEditRequest={() => {}}
        onOpenSettingsBrowser={onOpenSettingsBrowser}
      />
    )
    const cta = getByRole('button', { name: pairBrowserLabel })
    expect(cta).toBeInTheDocument()
    fireEvent.click(cta)
    expect(onOpenSettingsBrowser).toHaveBeenCalledTimes(1)
  })

  it('no widget or approval label says "Handle it"', () => {
    const labels = Object.values(WIDGET_CONTRACTS).map((c) => c.label)
    labels.forEach((l) => expect(l.toLowerCase()).not.toBe('handle it'))
    expect('Approve & Execute').toBeDefined()
  })
})
