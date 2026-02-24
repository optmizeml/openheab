'use client'

/**
 * PHASE 5: Post-Action Reassurance
 * 
 * After first guard activated, show:
 * "You're now protected from similar charges"
 * Not a celebration — reassurance
 */

import { useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Shield, CheckCircle2 } from 'lucide-react'

export function PostActionReassurance({ userId }: { userId: string }) {
  const [show, setShow] = useState(false)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    // Check if user just activated their first guard
    // This would be triggered by checking localStorage or a query param
    const justActivated = sessionStorage.getItem('guard_activated')
    
    if (justActivated === 'true') {
      setShow(true)
      sessionStorage.removeItem('guard_activated')
      // Auto-dismiss after 10 seconds
      setTimeout(() => setDismissed(true), 10000)
    }
  }, [userId])

  if (!show || dismissed) {
    return null
  }

  return (
    <Card className="border-emerald-200 bg-emerald-50/50 mb-4">
      <CardContent className="p-4">
        <div className="flex items-center gap-3">
          <Shield className="h-5 w-5 text-emerald-600" />
          <div className="flex-1">
            <p className="text-sm font-medium text-emerald-900">
              You're now protected from similar charges
            </p>
            <p className="text-xs text-emerald-700 mt-0.5">
              ExecutionOS is watching your accounts
            </p>
          </div>
          <button
            onClick={() => setDismissed(true)}
            className="text-emerald-400 hover:text-emerald-600"
          >
            ×
          </button>
        </div>
      </CardContent>
    </Card>
  )
}
