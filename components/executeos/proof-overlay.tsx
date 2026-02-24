'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface ProofOverlayProps {
  threadName?: string
  status?: string
  lastAction?: string
}

/**
 * Proof Overlay (DEV ONLY)
 * Small overlay for screen recordings showing current thread context
 */
export function ProofOverlay({ threadName, status, lastAction }: ProofOverlayProps) {
  const [visible, setVisible] = useState(false)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    // Only show in dev mode
    if (process.env.NODE_ENV === 'development' && !dismissed) {
      setVisible(true)
    }
  }, [dismissed])

  if (!visible || process.env.NODE_ENV === 'production') {
    return null
  }

  return (
    <div className="fixed bottom-4 right-4 z-50">
      <Card className="w-64 border-blue-200 bg-blue-50/90 shadow-lg">
        <CardContent className="p-3">
          <div className="flex items-start justify-between mb-2">
            <Badge variant="outline" className="text-xs">DEV: Proof Mode</Badge>
            <Button
              variant="ghost"
              size="sm"
              className="h-5 w-5 p-0"
              onClick={() => {
                setVisible(false)
                setDismissed(true)
              }}
            >
              <X className="h-3 w-3" />
            </Button>
          </div>
          <div className="space-y-1 text-xs">
            {threadName && (
              <div>
                <span className="font-medium text-slate-700">Thread:</span>{' '}
                <span className="text-slate-900">{threadName}</span>
              </div>
            )}
            {status && (
              <div>
                <span className="font-medium text-slate-700">Status:</span>{' '}
                <span className="text-slate-900">{status}</span>
              </div>
            )}
            {lastAction && (
              <div>
                <span className="font-medium text-slate-700">Last:</span>{' '}
                <span className="text-slate-900 truncate block">{lastAction}</span>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
