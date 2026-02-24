/**
 * App Top Bar
 * Global navigation bar for authenticated app
 * Shows: logo, status, STOP ALL, account
 */

'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Sparkles, Circle, Power, User } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

interface AppTopBarProps {
  activeGoalsCount: number
  needsInput: boolean
  blockedCount: number
}

export function AppTopBar({ activeGoalsCount, needsInput, blockedCount }: AppTopBarProps) {
  const router = useRouter()
  const [showStopAllDialog, setShowStopAllDialog] = useState(false)
  const [stopping, setStopping] = useState(false)

  // Determine global status
  let statusColor = 'bg-green-500'
  let statusText = 'Running'
  
  if (blockedCount > 0) {
    statusColor = 'bg-red-500'
    statusText = 'Paused'
  } else if (needsInput) {
    statusColor = 'bg-yellow-500'
    statusText = 'Needs input'
  } else if (activeGoalsCount === 0) {
    statusColor = 'bg-slate-400'
    statusText = 'Idle'
  }

  const handleStopAll = async () => {
    setStopping(true)
    try {
      const response = await fetch('/api/execution/global-kill', {
        method: 'POST',
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to stop execution')
      }

      // Show success and refresh
      setShowStopAllDialog(false)
      // Use router.push to ensure state is fresh
      router.push('/app')
      router.refresh()
    } catch (error: any) {
      alert(`Error: ${error.message}`)
    } finally {
      setStopping(false)
    }
  }

  return (
    <>
      <header className="sticky top-0 z-50 w-full border-b bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/60">
        <div className="flex h-16 items-center px-4 sm:px-6 lg:px-8">
          {/* Left: Logo */}
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-indigo-600" />
            <span className="text-lg font-semibold text-slate-900">ExecuteOS</span>
          </div>

          {/* Center: Status */}
          <div className="flex-1 flex items-center justify-center gap-2">
            <Circle className={`h-2 w-2 ${statusColor} rounded-full`} />
            <span className="text-sm text-slate-600">{statusText}</span>
            {activeGoalsCount > 0 && (
              <span className="text-xs text-slate-500">({activeGoalsCount} active)</span>
            )}
          </div>

          {/* Right: STOP ALL + Account */}
          <div className="flex items-center gap-3">
            {activeGoalsCount > 0 && (
              <Button
                variant="destructive"
                size="sm"
                onClick={() => setShowStopAllDialog(true)}
                className="gap-2"
              >
                <Power className="h-4 w-4" />
                STOP ALL
              </Button>
            )}
            
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="h-9 w-9 rounded-full">
                  <User className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>Account</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => router.push('/account')}>
                  Settings & Billing
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push('/approvals')}>
                  Approvals
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={async () => {
                  const { createClient } = await import('@/lib/supabase/client')
                  const supabase = createClient()
                  await supabase.auth.signOut()
                  router.push('/')
                }}>
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      {/* STOP ALL Confirmation Dialog */}
      <AlertDialog open={showStopAllDialog} onOpenChange={setShowStopAllDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Stop all execution now?</AlertDialogTitle>
            <AlertDialogDescription>
              This will immediately pause all running responsibilities. You can resume them individually from each responsibility page.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={stopping}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleStopAll}
              disabled={stopping}
              className="bg-red-600 hover:bg-red-700"
            >
              {stopping ? 'Stopping...' : 'Stop All'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
