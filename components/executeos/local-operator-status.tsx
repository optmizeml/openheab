'use client'

import { useState, useEffect } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { CheckCircle2, Power, Loader2, Clock } from 'lucide-react'

interface LocalOperatorStatusProps {
  userId: string
  showWhenConnected?: boolean // PHASE 3: Only show when connected (default) or always
}

export function LocalOperatorStatus({ userId, showWhenConnected = true }: LocalOperatorStatusProps) {
  const [status, setStatus] = useState<'connected' | 'disconnected' | 'connecting'>('disconnected')
  const [loading, setLoading] = useState(true)
  const [lastSeen, setLastSeen] = useState<string | null>(null)

  useEffect(() => {
    checkStatus()
    const interval = setInterval(checkStatus, 10000) // Check every 10 seconds
    return () => clearInterval(interval)
  }, [userId])

  async function checkStatus() {
    try {
      const response = await fetch('/api/extension/health')
      const data = await response.json()
      setStatus(data.connected ? 'connected' : 'disconnected')
      setLastSeen(data.lastSeen || null)
    } catch (error) {
      setStatus('disconnected')
    } finally {
      setLoading(false)
    }
  }

  function handleEnable() {
    // Open extension popup or show instructions
    window.open('chrome-extension://YOUR_EXTENSION_ID/popup.html', '_blank')
  }

  function handleContinueWithout() {
    // User chooses to continue without Local Operator
    // This will trigger fallback to browser operator or assisted path
    // The system will handle this automatically in the execution flow
  }

  // PHASE 3: Only show when connected (if showWhenConnected=true)
  if (showWhenConnected && status === 'disconnected' && !loading) {
    return null // Don't show disconnected state - it's not blocking
  }

  if (loading) {
    return null // Don't show loading state
  }

  // PHASE 3: Calm, non-blocking UI
  if (status === 'connected') {
    return (
      <Card className="p-2 border-green-200 bg-green-50">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-3 w-3 text-green-600" />
          <span className="text-xs font-medium text-green-700">Browser automation enabled</span>
          {lastSeen && (
            <span className="text-xs text-green-600 flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {formatLastSeen(lastSeen)}
            </span>
          )}
        </div>
      </Card>
    )
  }

  // PHASE 3: Non-blocking disconnected state (only shown if showWhenConnected=false)
  return (
    <Card className="p-3 border-slate-200 bg-slate-50">
      <div className="space-y-2">
        <div className="text-sm text-slate-700">
          I can automate in your browser. Want to enable it?
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="default"
            onClick={handleEnable}
            className="h-8 text-xs"
          >
            <Power className="h-3 w-3 mr-1" />
            Enable browser automation
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={handleContinueWithout}
            className="h-8 text-xs"
          >
            Continue without it
          </Button>
        </div>
        <div className="text-xs text-slate-500">
          Optional: Enables trusted automation in your authenticated browser session.
        </div>
      </div>
    </Card>
  )
}

function formatLastSeen(timestamp: string): string {
  const now = new Date()
  const lastSeen = new Date(timestamp)
  const diffMs = now.getTime() - lastSeen.getTime()
  const diffSec = Math.floor(diffMs / 1000)
  
  if (diffSec < 30) {
    return 'Just now'
  } else if (diffSec < 60) {
    return `${diffSec}s ago`
  } else if (diffSec < 3600) {
    const diffMin = Math.floor(diffSec / 60)
    return `${diffMin}m ago`
  } else {
    const diffHour = Math.floor(diffSec / 3600)
    return `${diffHour}h ago`
  }
}
