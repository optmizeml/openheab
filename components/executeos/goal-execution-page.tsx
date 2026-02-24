'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  XCircle,
  Info,
  Square,
  Loader2,
  Mail,
  ArrowLeft,
  TrendingUp,
  Activity,
  Sparkles,
  PauseCircle,
  PlayCircle,
  Repeat,
  Share2,
  Globe,
  Copy,
  Check,
} from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import { DeliverablesPanel } from './deliverables-panel'
import { ExecutionQueue } from './execution-queue'
import { LeadsPanel } from './leads-panel'
import { NextActionPreview } from './next-action-preview'
import { ExecutionHealth } from './execution-health'
import { NeedsYouPanel } from './needs-you-panel'

interface GoalExecutionPageProps {
  goal: any
  metrics: any[]
  initialEvents: any[]
}

export function GoalExecutionPage({ goal, metrics: initialMetrics, initialEvents: initialEventsData }: GoalExecutionPageProps) {
  const router = useRouter()
  const [events, setEvents] = useState(initialEventsData)
  const [metrics, setMetrics] = useState(initialMetrics)
  const [loading, setLoading] = useState(false)
  const [polling, setPolling] = useState(goal.status === 'running')
  const [needsGmail, setNeedsGmail] = useState(false)
  const [needsUpgrade, setNeedsUpgrade] = useState<{ planTier: string; capExceeded: any } | null>(null)
  const [recurringPaused, setRecurringPaused] = useState(goal.paused_at !== null)
  const [usage, setUsage] = useState<{ emailCount: number; emailCap: number; execCount: number; execCap: number; planTier: string } | null>(null)
  const [isPublic, setIsPublic] = useState(goal.public || false)
  const [shareCopied, setShareCopied] = useState(false)
  const [runningGoalsCount, setRunningGoalsCount] = useState(1)
  const eventsRef = useRef(events)

  const needsYou = (() => {
    if (goal.status !== 'paused' && goal.status !== 'running') return null
    const needReason = ['CAPTCHA', '2FA', 'confirm_payment']
    const e = events.find(
      (ev) =>
        (ev.kind === 'user_input_requested' && needReason.includes(ev.data_json?.reason)) ||
        ev.kind === 'NEEDS_USER_ACTION'
    )
    if (e) {
      return {
        reason: e.data_json?.reason || 'other',
        instructions: Array.isArray(e.data_json?.instructions) ? e.data_json.instructions : ['Complete the step in your browser.', 'Click Continue when done.'],
        runId: e.data_json?.runId || e.run_id || events[0]?.run_id,
        taskId: e.data_json?.taskId,
      }
    }
    if (goal.status === 'paused') {
      const runId = events[0]?.run_id
      if (runId) {
        return {
          reason: 'other',
          instructions: ['Execution is paused.', 'Click Continue to resume.'],
          runId,
          taskId: undefined as string | undefined,
        }
      }
    }
    return null
  })()

  // Keep ref in sync with events
  useEffect(() => {
    eventsRef.current = events
  }, [events])

  // Check if goal needs Gmail and show warning
  useEffect(() => {
    if (goal.type === 'GET_CLIENTS') {
      const gmailWarning = events.find(e => 
        e.kind === 'warning' && 
        e.data_json?.action === 'connect_gmail'
      )
      if (gmailWarning) {
        setNeedsGmail(true)
      }
    }
  }, [events, goal.type])

  // Check if goal needs upgrade
  useEffect(() => {
    const upgradeEvent = events.find(e => 
      e.kind === 'upgrade_required'
    )
    if (upgradeEvent && upgradeEvent.data_json) {
      setNeedsUpgrade({
        planTier: upgradeEvent.data_json.planTier || 'FREE',
        capExceeded: upgradeEvent.data_json.capExceeded,
      })
    } else {
      setNeedsUpgrade(null)
    }
  }, [events])

  // Phase 5: Fetch usage stats
  useEffect(() => {
    const fetchUsage = async () => {
      try {
        const response = await fetch(`/api/goals/${goal.id}/usage`)
        if (response.ok) {
          const data = await response.json()
          setUsage(data)
        }
      } catch (error) {
        // Ignore errors, usage display is optional
      }
    }
    fetchUsage()
    const interval = setInterval(fetchUsage, 30000) // Refresh every 30s
    return () => clearInterval(interval)
  }, [goal.id])

  // Fetch running goals count for Stop All (when needs-you or running)
  useEffect(() => {
    if (goal.status !== 'running' && goal.status !== 'paused') return
    const fetchRunning = async () => {
      try {
        const res = await fetch('/api/goals?status=running')
        if (res.ok) {
          const data = await res.json()
          const count = Array.isArray(data.goals) ? data.goals.length : 0
          setRunningGoalsCount(Math.max(1, count))
        }
      } catch {
        setRunningGoalsCount(1)
      }
    }
    fetchRunning()
  }, [goal.status])

  const handleConnectGmail = async () => {
    try {
      const response = await fetch('/api/auth/google')
      const data = await response.json()
      if (data.authUrl) {
        window.location.href = data.authUrl
      }
    } catch (err: any) {
      alert(`Error: ${err.message || 'Failed to connect Gmail'}`)
    }
  }

  const handleUpgrade = async (planTier: 'PRO' | 'ELITE') => {
    try {
      const response = await fetch('/api/stripe/create-checkout-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planTier }),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to create checkout session')
      }

      const { url } = await response.json()
      if (url) {
        window.location.href = url
      }
    } catch (err: any) {
      alert(`Error: ${err.message || 'Failed to start upgrade'}`)
    }
  }

  // Poll for new events
  useEffect(() => {
    if (!polling) return

    const interval = setInterval(async () => {
      try {
        // Use ref to get latest event timestamp (avoids closure issues)
        const latestEvent = eventsRef.current[0]
        const sinceParam = latestEvent?.ts ? `?since=${latestEvent.ts}` : ''
        const response = await fetch(`/api/goals/${goal.id}/events${sinceParam}`)
        if (response.ok) {
          const { events: newEvents } = await response.json()
          if (newEvents && newEvents.length > 0) {
            setEvents((prev) => [...newEvents, ...prev])
          }
        } else if (response.status === 404) {
          // Goal not found, stop polling
          setPolling(false)
        }

        // Refresh metrics
        try {
          const metricsResponse = await fetch(`/api/goals/${goal.id}/metrics`)
          if (metricsResponse.ok) {
            const { metrics: newMetrics } = await metricsResponse.json()
            setMetrics(newMetrics || [])
          }
        } catch (error) {
          // Metrics endpoint might not exist yet, ignore
        }
      } catch (error) {
        console.error('Error polling events:', error)
      }
    }, 2000) // Poll every 2 seconds

    return () => clearInterval(interval)
  }, [polling, goal.id])

  const handleStop = async () => {
    if (!confirm('Stop this goal?')) return

    setLoading(true)
    try {
      const response = await fetch(`/api/goals/${goal.id}/stop`, {
        method: 'POST',
      })

      if (!response.ok) {
        throw new Error('Failed to stop goal')
      }

      setPolling(false)
      router.refresh()
    } catch (err: any) {
      alert(`Error: ${err.message || err}`)
    } finally {
      setLoading(false)
    }
  }

  // Phase 4: Handle pause/resume recurring goal
  const handlePauseRecurring = async () => {
    setLoading(true)
    try {
      const response = await fetch(`/api/goals/${goal.id}/pause-recurring`, {
        method: 'POST',
      })

      if (!response.ok) {
        throw new Error('Failed to pause recurring goal')
      }

      setRecurringPaused(true)
      router.refresh()
    } catch (err: any) {
      alert(`Error: ${err.message || err}`)
    } finally {
      setLoading(false)
    }
  }

  const handleResumeRecurring = async () => {
    setLoading(true)
    try {
      const response = await fetch(`/api/goals/${goal.id}/resume-recurring`, {
        method: 'POST',
      })

      if (!response.ok) {
        throw new Error('Failed to resume recurring goal')
      }

      setRecurringPaused(false)
      router.refresh()
    } catch (err: any) {
      alert(`Error: ${err.message || err}`)
    } finally {
      setLoading(false)
    }
  }

  // Phase 6: Handle share
  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/goals/${goal.id}/share`
    
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${getGoalTitle()} - ExecuteOS`,
          text: `Check out my execution results on ExecuteOS!`,
          url: shareUrl,
        })
      } catch (err) {
        // User cancelled or error, fall back to copy
        copyToClipboard(shareUrl)
      }
    } else {
      copyToClipboard(shareUrl)
    }
  }

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setShareCopied(true)
      setTimeout(() => setShareCopied(false), 2000)
    } catch (err) {
      alert('Failed to copy link')
    }
  }

  // Phase 6: Toggle public sharing
  const handleTogglePublic = async () => {
    if (!isPublic && !confirm('Make this goal public? It will be visible in the gallery.')) {
      return
    }

    setLoading(true)
    try {
      const response = await fetch(`/api/goals/${goal.id}/toggle-public`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ public: !isPublic }),
      })

      if (!response.ok) {
        throw new Error('Failed to update sharing settings')
      }

      setIsPublic(!isPublic)
      router.refresh()
    } catch (err: any) {
      alert(`Error: ${err.message || err}`)
    } finally {
      setLoading(false)
    }
  }

  const getRecurrenceLabel = (recurrence: string) => {
    switch (recurrence) {
      case 'daily':
        return 'Runs daily'
      case 'weekly':
        return 'Runs weekly'
      case 'monthly':
        return 'Runs monthly'
      case 'forever':
        return 'Runs continuously'
      default:
        return 'Runs once'
    }
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'running':
        return (
          <Badge className="gap-1.5 bg-emerald-100 text-emerald-700 border-emerald-200 hover:bg-emerald-100">
            <Loader2 className="h-3 w-3 animate-spin" />
            Running
          </Badge>
        )
      case 'completed':
        return (
          <Badge className="bg-blue-100 text-blue-700 border-blue-200 hover:bg-blue-100">
            <CheckCircle2 className="h-3 w-3 mr-1" />
            Completed
          </Badge>
        )
      case 'paused':
        return (
          <Badge variant="outline" className="border-slate-300 text-slate-700">
            Paused
          </Badge>
        )
      case 'failed':
        return (
          <Badge className="bg-red-100 text-red-700 border-red-200 hover:bg-red-100">
            Failed
          </Badge>
        )
      default:
        return (
          <Badge variant="outline" className="border-slate-300 text-slate-700">
            {status}
          </Badge>
        )
    }
  }

  const getEventIcon = (kind: string) => {
    switch (kind) {
      case 'action':
        return <Clock className="h-4 w-4 text-blue-600" />
      case 'result':
        return <CheckCircle2 className="h-4 w-4 text-emerald-600" />
      case 'error':
        return <XCircle className="h-4 w-4 text-red-600" />
      case 'warning':
        return <AlertCircle className="h-4 w-4 text-amber-600" />
      case 'metric':
        return <TrendingUp className="h-4 w-4 text-purple-600" />
      case 'intent_received':
      case 'plan_generated':
        return <Sparkles className="h-4 w-4 text-indigo-600" />
      case 'plan_step_started':
        return <Clock className="h-4 w-4 text-blue-600" />
      case 'plan_step_completed':
        return <CheckCircle2 className="h-4 w-4 text-emerald-600" />
      case 'plan_step_simulated':
        return <Info className="h-4 w-4 text-amber-600" />
      case 'assisted_execute_ready':
        return <AlertCircle className="h-4 w-4 text-blue-600" />
      case 'browser_operator_ready':
        return <Activity className="h-4 w-4 text-purple-600" />
      case 'step_paused':
        return <Clock className="h-4 w-4 text-slate-600" />
      case 'integration_required':
        return <AlertCircle className="h-4 w-4 text-orange-600" />
      case 'user_input_requested':
        return <AlertCircle className="h-4 w-4 text-blue-600" />
      case 'execution_paused':
        return <Clock className="h-4 w-4 text-slate-600" />
      case 'execution_resumed':
        return <CheckCircle2 className="h-4 w-4 text-blue-600" />
      case 'execution_completed':
        return <CheckCircle2 className="h-4 w-4 text-emerald-600" />
      default:
        return <Info className="h-4 w-4 text-slate-600" />
    }
  }

  const getGoalTitle = () => {
    switch (goal.type) {
      case 'GET_CLIENTS':
        return 'Get Me Clients'
      case 'APPLY_JOBS':
        return 'Apply Everywhere'
      case 'RUN_SOCIAL':
        return 'Run My Social'
      case 'CUSTOM_EXECUTION':
        return goal.intent_text?.substring(0, 60) || 'Custom Goal'
      default:
        return goal.type
    }
  }

  const getGoalColor = () => {
    switch (goal.type) {
      case 'GET_CLIENTS':
        return 'from-blue-500 to-blue-600'
      case 'APPLY_JOBS':
        return 'from-emerald-500 to-emerald-600'
      case 'RUN_SOCIAL':
        return 'from-purple-500 to-purple-600'
      default:
        return 'from-slate-500 to-slate-600'
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <Button
              variant="ghost"
              onClick={() => router.push('/')}
              className="text-slate-600 hover:text-slate-900 -ml-2"
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back
            </Button>
            <div>
              <div className="flex items-center gap-3 mb-2">
                <div className={cn("w-12 h-12 rounded-xl bg-gradient-to-br flex items-center justify-center shadow-lg", getGoalColor())}>
                  <Activity className="h-6 w-6 text-white" />
                </div>
                <div>
                  <h1 className="text-3xl font-bold text-slate-900">{getGoalTitle()}</h1>
                  <p className="text-sm text-slate-500 mt-1">
                    Started {new Date(goal.created_at).toLocaleString()}
                  </p>
                  {/* Phase 4: Recurring Goal Info */}
                  {goal.recurrence && goal.recurrence !== 'once' && (
                    <div className="mt-2 flex items-center gap-2 text-xs">
                      <Repeat className="h-3 w-3 text-slate-400" />
                      <span className="text-slate-600">
                        {getRecurrenceLabel(goal.recurrence)}
                        {goal.next_run_at && !recurringPaused && (
                          <> • Next run: {new Date(goal.next_run_at).toLocaleString()}</>
                        )}
                        {goal.last_completed_at && (
                          <> • Last completed: {new Date(goal.last_completed_at).toLocaleString()}</>
                        )}
                        {recurringPaused && <span className="text-amber-600"> (Paused)</span>}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {getStatusBadge(goal.status)}
            {goal.status === 'running' && (
              <Button
                variant="destructive"
                onClick={handleStop}
                disabled={loading}
                className="shadow-lg"
              >
                <Square className="h-4 w-4 mr-2" />
                Stop
              </Button>
            )}
            {/* Phase 4: Recurring Goal Controls */}
            {goal.recurrence && goal.recurrence !== 'once' && (
              recurringPaused ? (
                <Button
                  variant="outline"
                  onClick={handleResumeRecurring}
                  disabled={loading}
                  className="border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                >
                  <PlayCircle className="h-4 w-4 mr-2" />
                  Resume Recurring
                </Button>
              ) : (
                <Button
                  variant="outline"
                  onClick={handlePauseRecurring}
                  disabled={loading}
                  className="border-amber-200 text-amber-700 hover:bg-amber-50"
                >
                  <PauseCircle className="h-4 w-4 mr-2" />
                  Pause Recurring
                </Button>
              )
            )}
            {/* Phase 6: Public Toggle */}
            <Button
              variant="outline"
              onClick={handleTogglePublic}
              disabled={loading}
              className={cn(
                "border-slate-200 text-slate-700 hover:bg-slate-50",
                isPublic && "border-indigo-200 text-indigo-700 hover:bg-indigo-50"
              )}
            >
              <Globe className="h-4 w-4 mr-2" />
              {isPublic ? 'Public' : 'Private'}
            </Button>
            {/* Phase 6: Share Button */}
            <Button
              variant="outline"
              onClick={handleShare}
              disabled={loading || !isPublic}
              className="border-slate-200 text-slate-700 hover:bg-slate-50"
              title={!isPublic ? 'Enable public sharing to share this goal' : 'Share this goal'}
            >
              {shareCopied ? (
                <>
                  <Check className="h-4 w-4 mr-2" />
                  Copied!
                </>
              ) : (
                <>
                  <Share2 className="h-4 w-4 mr-2" />
                  Share
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Phase 5: Usage Display */}
        {usage && (
          <Card className="border-slate-200 bg-white/80 backdrop-blur-sm shadow-lg">
            <CardContent className="pt-4 pb-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex-1">
                  <p className="text-xs font-semibold text-slate-700 mb-2">Daily Usage ({usage.planTier})</p>
                  <div className="space-y-2">
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-slate-600">Emails</span>
                        <span className="text-slate-700 font-medium">{usage.emailCount}/{usage.emailCap}</span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2">
                        <div
                          className={`h-2 rounded-full transition-all ${
                            usage.emailCount >= usage.emailCap
                              ? 'bg-red-500'
                              : usage.emailCount >= usage.emailCap * 0.8
                              ? 'bg-amber-500'
                              : 'bg-blue-500'
                          }`}
                          style={{ width: `${Math.min((usage.emailCount / usage.emailCap) * 100, 100)}%` }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-slate-600">Executions</span>
                        <span className="text-slate-700 font-medium">{usage.execCount}/{usage.execCap}</span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2">
                        <div
                          className={`h-2 rounded-full transition-all ${
                            usage.execCount >= usage.execCap
                              ? 'bg-red-500'
                              : usage.execCount >= usage.execCap * 0.8
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                          }`}
                          style={{ width: `${Math.min((usage.execCount / usage.execCap) * 100, 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Gmail Connection Warning */}
        {needsGmail && (
          <Card className="border-amber-200 bg-gradient-to-r from-amber-50 to-yellow-50/50 shadow-lg">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-amber-100 flex items-center justify-center">
                    <Mail className="h-6 w-6 text-amber-600" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-amber-900">Gmail not connected</p>
                    <p className="text-xs text-amber-700 mt-0.5">
                      Connect Gmail to send emails for this goal
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  onClick={handleConnectGmail}
                  className="bg-amber-600 hover:bg-amber-700 text-white shadow-md"
                >
                  Connect Gmail
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Needs you (CAPTCHA / 2FA / paused) — first-class state, one-tap Continue + Stop All */}
        {needsYou && needsYou.runId && (
          <NeedsYouPanel
            reason={needsYou.reason}
            instructions={needsYou.instructions}
            runId={needsYou.runId}
            goalId={goal.id}
            taskId={needsYou.taskId}
            runningGoalsCount={runningGoalsCount}
            onResume={async () => {}}
            onResumed={() => {
              router.refresh()
            }}
            onCantComplete={() => {
              if (confirm('Stop this run and return to the list?')) {
                handleStop()
              }
            }}
          />
        )}

        {/* Upgrade Required */}
        {needsUpgrade && (
          <Card className="border-purple-200 bg-gradient-to-r from-purple-50 to-indigo-50/50 shadow-lg">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-purple-100 flex items-center justify-center">
                    <TrendingUp className="h-6 w-6 text-purple-600" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-purple-900">Upgrade to continue</p>
                    <p className="text-xs text-purple-700 mt-0.5">
                      {needsUpgrade.capExceeded 
                        ? `Daily ${needsUpgrade.capExceeded.type} cap reached (${needsUpgrade.capExceeded.current}/${needsUpgrade.capExceeded.limit})`
                        : 'Daily execution limit reached'}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleUpgrade('PRO')}
                    className="border-purple-300 text-purple-700 hover:bg-purple-100"
                  >
                    Upgrade to PRO
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => handleUpgrade('ELITE')}
                    className="bg-purple-600 hover:bg-purple-700 text-white shadow-md"
                  >
                    Upgrade to ELITE
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Metrics */}
        <Card className="border-0 shadow-xl bg-white/80 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-slate-600" />
              Outcomes
            </CardTitle>
            <CardDescription className="text-slate-600">
              Real-time progress metrics
            </CardDescription>
          </CardHeader>
          <CardContent>
            {metrics.length > 0 ? (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {metrics.map((metric) => (
                  <div key={metric.id} className="text-center p-4 rounded-xl bg-gradient-to-br from-slate-50 to-slate-100/50 border border-slate-200">
                    <p className="text-3xl font-bold text-slate-900 mb-1">{metric.value}</p>
                    <p className="text-xs font-medium text-slate-600 uppercase tracking-wide">
                      {metric.key.replace(/_/g, ' ')}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-12">
                <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4">
                  <Activity className="h-8 w-8 text-slate-400" />
                </div>
                <p className="text-sm font-medium text-slate-600">No metrics yet</p>
                <p className="text-xs text-slate-500 mt-1">Metrics will appear as the goal progresses</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* STRATEGIC: Next Action Preview - Shows what will happen next */}
        {(goal.status === 'running' || goal.status === 'paused') && (
          <NextActionPreview goalId={goal.id} runId={events.length > 0 ? events[0].run_id : goal.id} />
        )}

        {/* Execution Queue */}
        {goal.status === 'running' || goal.status === 'paused' ? (
          <ExecutionQueue goalId={goal.id} />
        ) : null}

        {/* Leads */}
        {goal.type === 'GET_CLIENTS' && <LeadsPanel goalId={goal.id} />}

        {/* Deliverables */}
        <DeliverablesPanel goalId={goal.id} />

        {/* Timeline */}
        <Card className="border-0 shadow-xl bg-white/80 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Activity className="h-5 w-5 text-slate-600" />
              Live Timeline
            </CardTitle>
            <CardDescription className="text-slate-600">
              Real-time execution feed
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4 max-h-[600px] overflow-y-auto pr-2">
              {events.length === 0 ? (
                <div className="text-center py-16">
                  <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4">
                    <Info className="h-8 w-8 text-slate-400" />
                  </div>
                  <p className="text-sm font-medium text-slate-600">No events yet</p>
                  <p className="text-xs text-slate-500 mt-1">Events will appear here as execution progresses</p>
                </div>
              ) : (
                events.map((event, index) => (
                  <div key={event.id} className="flex gap-4 group">
                    <div className="flex-shrink-0 mt-1">
                      <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center group-hover:bg-slate-200 transition-colors">
                        {getEventIcon(event.kind)}
                      </div>
                      {index < events.length - 1 && (
                        <div className="w-0.5 h-full bg-slate-200 ml-4 -mt-2" />
                      )}
                    </div>
                    <div className="flex-1 pb-6 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-semibold text-slate-900">{event.message}</p>
                        <Badge 
                          variant="outline" 
                          className={cn(
                            "text-xs border-slate-200",
                            event.kind === 'result' && "border-emerald-200 text-emerald-700 bg-emerald-50",
                            event.kind === 'error' && "border-red-200 text-red-700 bg-red-50",
                            event.kind === 'warning' && "border-amber-200 text-amber-700 bg-amber-50",
                            event.kind === 'action' && "border-blue-200 text-blue-700 bg-blue-50",
                            event.kind === 'plan_generated' && "border-indigo-200 text-indigo-700 bg-indigo-50",
                            event.kind === 'plan_step_simulated' && "border-amber-200 text-amber-700 bg-amber-50",
                            event.kind === 'integration_required' && "border-orange-200 text-orange-700 bg-orange-50"
                          )}
                        >
                          {event.kind.replace(/_/g, ' ')}
                          {event.data_json?.simulated && ' (simulated)'}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-500">
                        {new Date(event.ts).toLocaleString()}
                      </p>
                      {event.data_json && Object.keys(event.data_json).length > 0 && (
                        <details className="mt-2">
                          <summary className="text-xs text-slate-600 cursor-pointer hover:text-slate-900 font-medium">
                            View details
                          </summary>
                          <pre className="mt-2 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs overflow-auto font-mono">
                            {JSON.stringify(event.data_json, null, 2)}
                          </pre>
                        </details>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
