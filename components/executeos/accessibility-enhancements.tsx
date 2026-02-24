/**
 * Accessibility Enhancements
 * 
 * PHASE 8: ARIA labels, keyboard navigation, screen reader support
 */

'use client'

import { useEffect, useRef } from 'react'

/**
 * Add ARIA labels to interactive elements
 */
export function useAriaLabels() {
  useEffect(() => {
    // Add ARIA labels to buttons without explicit labels
    const buttons = document.querySelectorAll('button:not([aria-label]):not([aria-labelledby])')
    buttons.forEach((button) => {
      const text = button.textContent?.trim()
      if (text && text.length > 0 && text.length < 50) {
        button.setAttribute('aria-label', text)
      }
    })

    // Add ARIA labels to icons
    const icons = document.querySelectorAll('[data-icon]:not([aria-label])')
    icons.forEach((icon) => {
      const parent = icon.closest('button, a, [role="button"]')
      if (parent && !parent.getAttribute('aria-label')) {
        const iconName = icon.getAttribute('data-icon') || 'icon'
        parent.setAttribute('aria-label', iconName)
      }
    })
  }, [])
}

/**
 * Keyboard navigation support
 */
export function useKeyboardNavigation() {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Escape key closes modals/drawers
      if (e.key === 'Escape') {
        const modals = document.querySelectorAll('[role="dialog"]:not([aria-hidden="true"])')
        const drawers = document.querySelectorAll('[data-state="open"]')
        
        if (modals.length > 0) {
          const lastModal = modals[modals.length - 1] as HTMLElement
          const closeButton = lastModal.querySelector('[data-close-button]') as HTMLElement
          closeButton?.click()
          e.preventDefault()
        } else if (drawers.length > 0) {
          const lastDrawer = drawers[drawers.length - 1] as HTMLElement
          const closeButton = lastDrawer.querySelector('[data-close-button]') as HTMLElement
          closeButton?.click()
          e.preventDefault()
        }
      }

      // Ctrl/Cmd + K opens command palette (if exists)
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        const commandPalette = document.querySelector('[data-command-palette]') as HTMLElement
        if (commandPalette) {
          commandPalette.click()
          e.preventDefault()
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])
}

/**
 * Focus management for modals
 */
export function useFocusManagement(isOpen: boolean) {
  const containerRef = useRef<HTMLDivElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (isOpen) {
      // Store previous focus
      previousFocusRef.current = document.activeElement as HTMLElement

      // Focus first focusable element in modal
      setTimeout(() => {
        const focusable = containerRef.current?.querySelector(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        ) as HTMLElement
        focusable?.focus()
      }, 100)
    } else {
      // Restore previous focus
      previousFocusRef.current?.focus()
    }
  }, [isOpen])

  return containerRef
}

/**
 * Screen reader announcements
 */
export function useScreenReaderAnnounce(message: string, priority: 'polite' | 'assertive' = 'polite') {
  useEffect(() => {
    if (!message) return

    const announcement = document.createElement('div')
    announcement.setAttribute('role', 'status')
    announcement.setAttribute('aria-live', priority)
    announcement.setAttribute('aria-atomic', 'true')
    announcement.className = 'sr-only'
    announcement.textContent = message

    document.body.appendChild(announcement)

    // Remove after announcement
    setTimeout(() => {
      document.body.removeChild(announcement)
    }, 1000)

    return () => {
      if (document.body.contains(announcement)) {
        document.body.removeChild(announcement)
      }
    }
  }, [message, priority])
}

/**
 * Skip to main content link
 */
export function SkipToMainContent() {
  return (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-indigo-600 focus:text-white focus:rounded-md"
    >
      Skip to main content
    </a>
  )
}
