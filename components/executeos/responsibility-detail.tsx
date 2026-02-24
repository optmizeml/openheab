/**
 * Responsibility Detail Component
 * Core product surface: Execution Queue → Timeline → Receipts → Health
 */

'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ExecutionQueue } from './execution-queue'
import { ExecutionTimeline } from './execution-timeline'
import { ReceiptsPanel } from './receipts-panel'
import { ExecutionHealth } from './execution-health'
import { NextActionPreview } from './next-action-preview'
import { Pause, Play, Share2, MoreVertical, Settings } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

interface ResponsibilityDetailProps {
  goal: any
  responsibility: any
  initialMetrics: any[]
  initialEvents: any[]
  initialDeliverables: any[]
}

export function ResponsibilityDetail({
  goal,
  responsibility,
  initialMetrics,
  initialEvents,
  initialDeliverables,
}: ResponsibilityDetailProps) {
  const router = useRouter()
  const [isPaused, setIsPaused] = useState(goal.status === 'paused')
  const [pausing, setPausing] = useState(false)

  const title = responsibility?.outcome || goal.intent_text || `${goal.type} goal`
  const domain = responsibility?.domain
  const state = responsibility?.state || 'pre_validation'

  const handlePauseResume = async () => {
    setPausing(true)
    try {
      const endpoint = isPaused ? 'resume' : 'pause'
      const response = await fetch(`/api/goals/${goal.id}/${endpoint}`, {
        method: 'POST',
      })

      if (!response.ok) {
        const error = await response.json()
        const errorMessage = error.message || 'Failed to pause/resume'
        const requestId = error.requestId ? ` (Request ID: ${error.requestId})` : ''
        throw new Error(`${errorMessage}${requestId}`)
      }

      const result = await response.json()
      if (result.ok) {
        setIsPaused(!isPaused)
        router.refresh()
      } else {
        throw new Error(result.message || 'Failed to pause/resume')
      }
    } catch (error: any) {
      alert(`Error: ${error.message}`)
    } finally {
      setPausing(false)
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:pl-72">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex-1">
            <h1 className="text-3xl font-bold text-slate-900 mb-2">
              Handling: {title}
            </h1>
            <p className="text-slate-600 mb-3">
              I'll run this continuously and escalate only when needed.
            </p>
            {domain && (
              <Badge variant="outline" className="bg-slate-50 text-slate-700 border-slate-200">
                Detected: {domain.charAt(0).toUpperCase() + domain.slice(1)}
              </Badge>
            )}
          </div>
          
          <div className="flex items-center gap-2">
            <Button
              variant={isPaused ? 'default' : 'outline'}
              size="sm"
              onClick={handlePauseResume}
              disabled={pausing}
              className="gap-2"
            >
              {isPaused ? (
                <>
                  <Play className="h-4 w-4" />
                  Resume
                </>
              ) : (
                <>
                  <Pause className="h-4 w-4" />
                  Pause
                </>
              )}
            </Button>
            
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push(`/goals/${goal.id}/share`)}
              className="gap-2"
            >
              <Share2 className="h-4 w-4" />
              Share
            </Button>
            
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Actions</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem>Rename</DropdownMenuItem>
                <DropdownMenuItem>Escalation sensitivity</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-red-600">
                  Stop permanently
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>

      {/* Next Action Preview */}
      <div className="mb-8">
        <NextActionPreview goalId={goal.id} />
      </div>

      {/* Main Content Grid */}
      <div className="grid gap-8 lg:grid-cols-3">
        {/* Left Column: Execution Queue (Primary) */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="border-slate-200">
            <CardHeader>
              <CardTitle>Execution Queue</CardTitle>
              <CardDescription>
                What's happening, what's next, what's blocked
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ExecutionQueue goalId={goal.id} />
            </CardContent>
          </Card>

          <Card className="border-slate-200">
            <CardHeader>
              <CardTitle>Timeline</CardTitle>
              <CardDescription>
                What already happened, real actions only
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ExecutionTimeline
                goalId={goal.id}
                initialEvents={initialEvents}
              />
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Receipts + Health */}
        <div className="space-y-6">
          <Card className="border-slate-200">
            <CardHeader>
              <CardTitle>Receipts</CardTitle>
              <CardDescription>
                Proof of what was completed
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ReceiptsPanel
                goalId={goal.id}
                initialDeliverables={initialDeliverables}
              />
            </CardContent>
          </Card>

          <Card className="border-slate-200">
            <CardHeader>
              <CardTitle>Execution Health</CardTitle>
            </CardHeader>
            <CardContent>
              <ExecutionHealth goalId={goal.id} />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
