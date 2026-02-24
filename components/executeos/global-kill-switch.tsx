'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { AlertTriangle, Power } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'

interface GlobalKillSwitchProps {
  runningGoalsCount?: number
}

/**
 * GLOBAL KILL SWITCH
 * Emergency stop for all running goals
 * Critical trust & safety feature
 */
export function GlobalKillSwitch({ runningGoalsCount = 0 }: GlobalKillSwitchProps) {
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)

  const handleKillAll = async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/execution/global-kill', {
        method: 'POST',
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to stop execution')
      }

      const result = await response.json()
      setOpen(false)
      
      // Refresh page to show updated state
      window.location.reload()
    } catch (err: any) {
      alert(`Error: ${err.message || 'Failed to stop execution'}`)
    } finally {
      setLoading(false)
    }
  }

  if (runningGoalsCount === 0) {
    return null
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button
          variant="destructive"
          size="sm"
          className="bg-red-600 hover:bg-red-700 text-white shadow-lg"
        >
          <Power className="h-4 w-4 mr-2" />
          Stop All ({runningGoalsCount})
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-red-600" />
            Stop All Execution?
          </AlertDialogTitle>
          <AlertDialogDescription>
            This will immediately pause all {runningGoalsCount} running goal(s). 
            Execution will stop, but goals can be resumed later.
            <br /><br />
            <strong>This action cannot be undone automatically.</strong>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleKillAll}
            disabled={loading}
            className="bg-red-600 hover:bg-red-700"
          >
            {loading ? 'Stopping...' : 'Stop All Execution'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
