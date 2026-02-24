/**
 * Share modal hardening.
 * - Create link triggers fetch once even on double click
 * - Failure shows exact error copy
 * - Buttons are type="button" and do not submit main form
 * @vitest-environment jsdom
 */

import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ShareArtifactModal } from '@/components/executeos/share-artifact-modal'

describe('Share modal hardening', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('create link triggers fetch once even on double click', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ public_url: 'https://app.example.com/r/receipt/abc' }),
    } as Response)

    const onOpenChange = vi.fn()
    render(
      <ShareArtifactModal
        open={true}
        onOpenChange={onOpenChange}
        runId="r1"
        receiptPayload={{ headline: 'Done' }}
      />
    )

    const createBtn = screen.getByRole('button', { name: /create link/i })
    expect(createBtn).toHaveAttribute('type', 'button')

    fireEvent.click(createBtn)
    fireEvent.click(createBtn)
    await new Promise((r) => setTimeout(r, 50))

    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/artifacts',
      expect.objectContaining({ method: 'POST' })
    )
    fetchSpy.mockRestore()
  })

  it('failure shows exact error copy', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: false } as Response)

    render(
      <ShareArtifactModal
        open={true}
        onOpenChange={vi.fn()}
        runId="r1"
        receiptPayload={{ headline: 'Done' }}
      />
    )

    const createBtn = screen.getByRole('button', { name: /create link/i })
    fireEvent.click(createBtn)
    await new Promise((r) => setTimeout(r, 100))

    expect(screen.getByText("I couldn't create a link. Please try again.")).toBeInTheDocument()
  })

  it('buttons are type="button" and do not submit main form', () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault())
    render(
      <form onSubmit={onSubmit} data-testid="main-form">
        <ShareArtifactModal
          open={true}
          onOpenChange={vi.fn()}
          runId="r1"
          receiptPayload={{ headline: 'Done' }}
        />
      </form>
    )

    const buttons = screen.getAllByRole('button')
    buttons.forEach((btn) => {
      expect(btn).toHaveAttribute('type', 'button')
    })
    fireEvent.click(screen.getByRole('button', { name: /create link/i }))
    expect(onSubmit).not.toHaveBeenCalled()
  })
})
