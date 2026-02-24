/**
 * TRUST INFRASTRUCTURE LAYER - Undo Window UI
 * 
 * PHASE 2: Show reversibility window and allow undo
 */

'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Undo2, Clock, CheckCircle2 } from 'lucide-react'
import { cn } from '@/lib/utils/cn'

interface ReversibleAction {
  id: string
  actionDescription: string
  performedAt: Date
  reversalWindowMinutes: number
  expirationTime: Date
}

interface UndoWindowProps {
  userId: string
  onUndo?: (actionId: string) => Promise<void>
}

export function UndoWindow({ userId, onUndo }: UndoWindowProps) {
  const [actions, setActions] = useState<ReversibleAction[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadReversibleActions()
    // Refresh every minute to update countdown
    const interval = setInterval(loadReversibleActions, 60000)
    return () => clearInterval(interval)
  }, [userId])

  async function loadReversibleActions() {
    try {
      const res = await fetch('/api/trust/reversible-actions')
      if (res.ok) {
        const data = await res.json()
        setActions(data.actions || [])
      }
    } catch (error) {
      console.error('Failed to load reversible actions:', error)
    } finally {
      setLoading(false)
    }
  }

  async function handleUndo(actionId: string) {
    try {
      const res = await fetch('/api/trust/undo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actionId }),
      })

      if (res.ok) {
        await loadReversibleActions()
        if (onUndo) {
          await onUndo(actionId)
        }
      } else {
        const error = await res.json()
        alert(error.error || 'Failed to undo action')
      }
    } catch (error) {
      console.error('Failed to undo:', error)
      alert('Failed to undo action')
    }
  }

  function getTimeRemaining(expirationTime: Date): string {
    const now = new Date()
    const diff = expirationTime.getTime() - now.getTime()

    if (diff <= 0) {
      return 'Expired'
    }

    const minutes = Math.floor(diff / (1000 * 60))
    const hours = Math.floor(minutes / 60)

    if (hours > 0) {
      return `${hours}h ${minutes % 60}m remaining`
    }
    return `${minutes}m remaining`
  }

  if (loading) {
    return null
  }

  if (actions.length === 0) {
    return null
  }

  return (
    <Card className="border-blue-200 bg-blue-50/50">
      <CardContent className="p-4">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-blue-600" />
            <h3 className="font-medium text-slate-900">Reversible Actions</h3>
          </div>
          {actions.map((action) => {
            const timeRemaining = getTimeRemaining(action.expirationTime)
            const isExpiringSoon = new Date(action.expirationTime).getTime() - Date.now() < 30 * 60 * 1000 // 30 minutes

            return (
              <div
                key={action.id}
                className={cn(
                  'flex items-start justify-between p-3 border rounded-lg',
                  isExpiringSoon ? 'border-amber-300 bg-amber-50' : 'border-blue-200 bg-white'
                )}
              >
                <div className="flex-1">
                  <p className="text-sm font-medium text-slate-900">{action.actionDescription}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <Badge variant="outline" className="text-xs">
                      {timeRemaining}
                    </Badge>
                    <span className="text-xs text-slate-500">
                      We'll keep this reversible for {timeRemaining}
                    </span>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleUndo(action.id)}
                  className="ml-4"
                  disabled={timeRemaining === 'Expired'}
                >
                  <Undo2 className="h-3 w-3 mr-1" />
                  Undo
                </Button>
              </div>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}
