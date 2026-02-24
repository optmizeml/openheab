/**
 * V10 — Subtle Inline Authority Badge
 * Shows "This is handled automatically now." under command bar
 */

'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { shouldShowAuthorityMagic, markAuthorityMagicShown } from '@/lib/v10/authority-magic'

interface V10AuthorityBadgeProps {
  organizationId: string
  actionFamily: string
}

export function V10AuthorityBadge({ organizationId, actionFamily }: V10AuthorityBadgeProps) {
  const [showBadge, setShowBadge] = useState(false)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    const checkBadge = async () => {
      if (dismissed || !organizationId || !actionFamily || actionFamily === 'unknown') {
        return
      }

      const supabase = createClient()
      const check = await shouldShowAuthorityMagic(supabase, organizationId, actionFamily)

      if (check.shouldShow) {
        setShowBadge(true)
        await markAuthorityMagicShown(supabase, organizationId, actionFamily)
      }
    }

    checkBadge()
  }, [organizationId, actionFamily, dismissed])

  if (!showBadge || dismissed) return null

  return (
    <div className="mb-2 text-xs text-emerald-700 flex items-center gap-1">
      <span className="text-emerald-600">✓</span>
      <span>This is handled automatically now.</span>
      <button
        onClick={() => {
          setDismissed(true)
          setShowBadge(false)
        }}
        className="text-emerald-600 hover:text-emerald-800 ml-1"
        aria-label="Dismiss"
      >
        ×
      </button>
    </div>
  )
}
