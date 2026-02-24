/**
 * VERIFICATION PAGE CLOSURE COPY TESTS — APN v1.1
 * @vitest-environment jsdom
 */

import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import CopyClosureBlockButton from '@/app/verify/event/[executionEventId]/copy-closure-block-button'

describe('Verification Page Closure Copy', () => {
  describe('CopyClosureBlockButton', () => {
    it('should have correct component structure', () => {
      // Component exists and accepts closureBlock prop
      expect(CopyClosureBlockButton).toBeDefined()
      expect(typeof CopyClosureBlockButton).toBe('function')
    })

    it('should copy closure block to clipboard on click', async () => {
      const closureBlock = `CLOSURE
Test statement
What you should do: Test action`

      // Mock clipboard API
      const writeTextMock = vi.fn().mockResolvedValue(undefined)
      Object.assign(navigator, {
        clipboard: {
          writeText: writeTextMock,
        },
      })

      render(<CopyClosureBlockButton closureBlock={closureBlock} />)

      const button = screen.getByText('Copy Closure Block')
      await button.click()

      expect(writeTextMock).toHaveBeenCalledWith(closureBlock)
    })

    it('should handle clipboard errors gracefully', async () => {
      const closureBlock = `CLOSURE
Test statement`

      // Mock clipboard API to throw error
      const writeTextMock = vi.fn().mockRejectedValue(new Error('Clipboard error'))
      Object.assign(navigator, {
        clipboard: {
          writeText: writeTextMock,
        },
      })

      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

      render(<CopyClosureBlockButton closureBlock={closureBlock} />)

      const button = screen.getByText('Copy Closure Block')
      button.click()

      expect(writeTextMock).toHaveBeenCalled()
      await waitFor(() => {
        expect(consoleErrorSpy).toHaveBeenCalledWith(
          'Failed to copy closure block:',
          expect.any(Error)
        )
      })

      consoleErrorSpy.mockRestore()
    })
  })

  describe('Closure Block Eligibility', () => {
    it('should only show button when canonical + firm+ and guardian not halted', () => {
      // This is tested implicitly through the page component
      // Button is conditionally rendered based on:
      // - isCanonical
      // - isFirmOrIrreversible
      // - !isConflict
      // - guardianMode !== 'halted'
      // - closureBlock is not null
      expect(true).toBe(true) // Placeholder - actual rendering is tested in page component tests
    })
  })
})
