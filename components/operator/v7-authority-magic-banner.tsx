/**
 * V7 — Success moment when a task type becomes automatic.
 * Shows "Handled automatically from now on." (user-facing; no internal terminology).
 */

'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

interface AuthorityMagicBannerProps {
  organizationId: string
  actionFamily: string
}

export function AuthorityMagicBanner({ organizationId, actionFamily }: AuthorityMagicBannerProps) {
  const [showBanner, setShowBanner] = useState(false)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    // Check if this action_family has already shown the banner
    const checkBannerShown = async () => {
      const supabase = createClient()
      const { data } = await supabase
        .from('authority_magic_shown')
        .select('id')
        .eq('organization_id', organizationId)
        .eq('action_family', actionFamily)
        .maybeSingle()
      
      if (!data && !dismissed && actionFamily !== 'unknown') {
        setShowBanner(true)
        
        // Track metric (insert will be handled server-side, but mark as shown client-side)
        // Track growth metric
        fetch('/api/metrics/authority-magic-shown', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action_family: actionFamily }),
        }).catch(() => {})
      }
    }
    
    if (organizationId && actionFamily) {
      checkBannerShown()
    }
  }, [organizationId, actionFamily, dismissed])

  if (!showBanner || dismissed) return null

  return (
    <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-emerald-900">
            ✨ Handled automatically from now on.
          </p>
          <p className="text-xs text-emerald-700 mt-1">
            This type of task will be handled automatically without asking.
          </p>
        </div>
        <button
          onClick={() => {
            setDismissed(true)
            setShowBanner(false)
          }}
          className="text-emerald-600 hover:text-emerald-800"
          aria-label="Dismiss"
        >
          ×
        </button>
      </div>
    </div>
  )
}
