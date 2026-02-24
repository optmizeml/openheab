/**
 * Approval panel flow: APPROVAL_REQUIRED -> Approve calls correct payload; Edit request clears.
 * CI-core. Includes contract tests and DOM tests (jsdom) for click -> fetch / callback.
 * @vitest-environment jsdom
 */

import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { deriveUiState } from '@/lib/executeos/ui-state'
import { ApprovalPanel } from '@/components/executeos/approval-panel'

describe('Approval panel flow', () => {
  it('APPROVAL_REQUIRED state has primaryCta payload with intentEnvelope, goalId, runId for POST /api/execution/approve', () => {
    const state = deriveUiState({
      events: [],
      goal: { id: 'g1' },
      preference: 'assist',
      approvalRequired: true,
      intentEnvelope: {
        userText: 'Book a flight',
        source: 'chat_input',
        clientActionId: 'c1',
      },
      runId: 'r1',
    })
    expect(state.status).toBe('APPROVAL_REQUIRED')
    const payload = state.primaryCta.payload as { intentEnvelope?: unknown; goalId?: string; runId?: string }
    expect(payload).toBeDefined()
    expect(payload?.intentEnvelope).toBeDefined()
    expect((payload?.intentEnvelope as any)?.userText).toBe('Book a flight')
    expect(payload?.goalId).toBe('g1')
    expect(payload?.runId).toBe('r1')
  })

  it('APPROVAL_REQUIRED secondary CTA is EDIT_REQUEST for Edit request', () => {
    const state = deriveUiState({
      events: [],
      goal: { id: 'g1' },
      preference: 'assist',
      approvalRequired: true,
      intentEnvelope: { userText: 'Send emails', source: 'chat_input', clientActionId: 'c2' },
    })
    expect(state.status).toBe('APPROVAL_REQUIRED')
    expect(state.secondaryCta?.action).toBe('EDIT_REQUEST')
    expect(state.secondaryCta?.label).toBe('Edit request')
  })

  it('approve payload shape matches POST /api/execution/approve body contract', () => {
    const state = deriveUiState({
      events: [],
      goal: { id: 'goal-1' },
      preference: 'execute',
      approvalRequired: true,
      intentEnvelope: { userText: 'Run report', source: 'chat_input', clientActionId: 'cx' },
      runId: 'run-1',
    })
    const payload = state.primaryCta.payload as { intentEnvelope: unknown; goalId: string; runId: string }
    expect(payload.intentEnvelope).toBeDefined()
    expect(payload.goalId).toBe('goal-1')
    expect(payload.runId).toBe('run-1')
  })

  describe('ApprovalPanel DOM (jsdom)', () => {
    beforeEach(() => {
      vi.clearAllMocks()
    })

    it('clicking Approve & Execute calls onApprove with intentEnvelope, goalId, runId', () => {
      const onApprove = vi.fn()
      const onEditRequest = vi.fn()
      const envelope = { userText: 'Send emails', source: 'chat_input', clientActionId: 'c2' }
      render(
        <ApprovalPanel
          message="Review and approve the plan"
          intentEnvelope={envelope}
          goalId="g2"
          runId="r2"
          onApprove={onApprove}
          onEditRequest={onEditRequest}
        />
      )
      const approveBtn = screen.getByRole('button', { name: /approve/i })
      fireEvent.click(approveBtn)
      expect(onApprove).toHaveBeenCalledTimes(1)
      expect(onApprove).toHaveBeenCalledWith({
        intentEnvelope: envelope,
        goalId: 'g2',
        runId: 'r2',
      })
      expect(onEditRequest).not.toHaveBeenCalled()
    })

    it('clicking Edit request calls onEditRequest', () => {
      const onApprove = vi.fn()
      const onEditRequest = vi.fn()
      render(
        <ApprovalPanel
          message="Review and approve"
          onApprove={onApprove}
          onEditRequest={onEditRequest}
          editLabel="Edit request"
        />
      )
      const editBtn = screen.getByRole('button', { name: /edit request/i })
      fireEvent.click(editBtn)
      expect(onEditRequest).toHaveBeenCalledTimes(1)
      expect(onApprove).not.toHaveBeenCalled()
    })

    it('approve triggers fetch POST /api/execution/approve when parent wires onApprove to fetch', async () => {
      const fetchSpy = vi.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => ({ goalId: 'g1', runId: 'r1' }) } as Response)
      const envelope = { userText: 'Run it', source: 'chat_input', clientActionId: 'cx' }
      const onApprove = async (p: { intentEnvelope: unknown; goalId?: string; runId?: string }) => {
        await fetch('/api/execution/approve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(p),
        })
      }
      render(
        <ApprovalPanel
          message="Approve to run"
          intentEnvelope={envelope}
          goalId="g1"
          runId="r1"
          onApprove={onApprove}
          onEditRequest={() => {}}
        />
      )
      const approveBtn = screen.getByRole('button', { name: /approve/i })
      fireEvent.click(approveBtn)
      await waitFor(() => {
        expect(fetchSpy).toHaveBeenCalledWith(
          '/api/execution/approve',
          expect.objectContaining({
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
          })
        )
      })
      const callBody = JSON.parse((fetchSpy.mock.calls[0][1] as RequestInit).body as string)
      expect(callBody.intentEnvelope).toEqual(envelope)
      expect(callBody.goalId).toBe('g1')
      expect(callBody.runId).toBe('r1')
      fetchSpy.mockRestore()
    })
  })
})
