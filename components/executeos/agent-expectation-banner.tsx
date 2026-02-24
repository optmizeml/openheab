'use client'

/**
 * Permanent explanation banner shown before first execution completes.
 * "I perform real actions. If a site needs login, approval, or verification, I'll pause and continue after you confirm."
 * Never shown again after first successful completion (stored in localStorage).
 */

import { useState, useEffect } from 'react'

const STORAGE_KEY = 'executeos_first_run_completed'

export function AgentExpectationBanner() {
  const [show, setShow] = useState(false)

  useEffect(() => {
    try {
      const completed = localStorage.getItem(STORAGE_KEY) === 'true'
      setShow(!completed)
    } catch {
      setShow(true)
    }
  }, [])

  if (!show) return null

  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm text-amber-900">
      <p className="font-medium">I perform real actions.</p>
      <p className="mt-1 text-amber-800">
        If a site needs login, approval, or verification, I&apos;ll pause and continue after you confirm.
      </p>
    </div>
  )
}

/** Call when user has completed their first run successfully (e.g. COMPLETED state). */
export function markFirstRunCompleted(): void {
  try {
    localStorage.setItem(STORAGE_KEY, 'true')
  } catch {
    // ignore
  }
}

/** For human-test mode: reset so banner shows again. */
export function resetFirstRunCompleted(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}
