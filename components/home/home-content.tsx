'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { formatTimeSaved } from '@/lib/utils/time-saved'
import { generateWeeklyRecap, formatWeeklyRecapText } from '@/lib/utils/weekly-recap'
import { AppShell } from '@/components/app/app-shell'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  Mic,
  Zap,
  ZapOff,
  RefreshCw,
  Copy,
  X,
  Check,
  XCircle,
  Play,
  Sparkles,
  Info,
  ChevronDown,
  ChevronUp,
  Loader2,
  Download,
} from 'lucide-react'
import type { User } from '@supabase/supabase-js'
import type { IdentityProfile, AgentAction } from '@/types/database'
import type { DailyRecap } from '@/lib/utils/daily-recap'
import type { SubscriptionPlan } from '@/lib/utils/subscriptions'
import { cn } from '@/lib/utils/cn'

interface HomeContentProps {
  user: User
  profile: IdentityProfile
  firstName: string
  stats: { tasksHandled: number; messagesHandled: number; timeSavedMinutes: number }
  dailyRecap: DailyRecap
  doneActions: AgentAction[]
  doingActions: AgentAction[]
  needsYouActions: AgentAction[]
  onboardingChecklist: {
    connect_google: boolean
    connect_slack: boolean
    run_first_sync: boolean
    review_needs_you: boolean
    set_autopilot_mode: boolean
  }
  autopilotScore?: { score: number; totalActions: number; completedActions: number; needsUserActions: number }
  backlogCount?: number
  subscriptionPlan?: SubscriptionPlan | null
  runsToday?: number
  projects?: any[]
  deliverables?: any[]
}

const COMMAND_EXAMPLES = [
  'Reply to my emails',
  'Take care of my calendar',
  'Manage my inbox',
  'Finish my assignment',
  'Confirm what needs my attention',
]

export function HomeContent({
  user,
  profile,
  firstName,
  stats,
  dailyRecap,
  doneActions,
  doingActions,
  needsYouActions,
  onboardingChecklist,
  autopilotScore,
  backlogCount = 0,
  subscriptionPlan,
  runsToday = 0,
  projects = [],
  deliverables = [],
}: HomeContentProps) {
  const router = useRouter()
  const supabase = createClient()
  const [loading, setLoading] = useState(false)
  const [command, setCommand] = useState('')
  const [commandLoading, setCommandLoading] = useState(false)
  const [autopilotEnabled, setAutopilotEnabled] = useState(profile.autopilot_enabled ?? true)
  const [showWeeklyRecap, setShowWeeklyRecap] = useState(false)
  const [weeklyRecapText, setWeeklyRecapText] = useState('')
  const [copied, setCopied] = useState(false)
  const [expandedActions, setExpandedActions] = useState<Set<string>>(new Set())

  const handleRunMyDay = async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/orchestrator/run', { method: 'POST' })
      const result = await response.json()
      
      if (!response.ok) {
        throw new Error(result.error || 'Failed to run orchestrator')
      }

      if (result.requiresUpgrade || result.exceededBudget) {
        const upgrade = confirm(
          result.limitInfo
            ? `Daily limit reached (${result.limitInfo.runsToday}/${result.limitInfo.maxRuns} runs). Upgrade to Pro for unlimited runs?`
            : 'Plan limit reached. Upgrade to Pro for more capacity?'
        )
        
        if (upgrade) {
          router.push('/settings?upgrade=true')
        }
      }

      router.refresh()
    } catch (err: any) {
      alert(`Error: ${err.message || err}`)
    } finally {
      setLoading(false)
    }
  }

  const handleSyncNow = async () => {
    setLoading(true)
    try {
      await Promise.all([
        fetch('/api/gmail/sync', { method: 'POST' }),
        fetch('/api/slack/sync', { method: 'POST' }),
        fetch('/api/calendar/sync', { method: 'POST' }),
      ])
      router.refresh()
    } catch (err: any) {
      alert(`Error: ${err.message || err}`)
    } finally {
      setLoading(false)
    }
  }

  const handleCommandSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!command.trim()) return

    setCommandLoading(true)
    try {
      // Route to projects API (zero-config universal execution)
      const response = await fetch('/api/projects/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ goal: command.trim() }),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to start project')
      }

      const result = await response.json()
      
      setCommand('')
      router.refresh()
      
      // Show success message
      if (result.project) {
        // Project created, execution started
        // User will see deliverables appear as they're generated
      }
    } catch (err: any) {
      alert(`Error: ${err.message || err}`)
    } finally {
      setCommandLoading(false)
    }
  }

  const handleToggleAutopilot = async () => {
    const newValue = !autopilotEnabled
    setAutopilotEnabled(newValue)
    try {
      await supabase
        .from('identity_profiles')
        .update({ autopilot_enabled: newValue })
        .eq('user_id', user.id)
      router.refresh()
    } catch (err) {
      alert('Failed to update autopilot setting')
      setAutopilotEnabled(!newValue)
    }
  }

  const getGreeting = () => {
    const hour = new Date().getHours()
    if (hour < 12) return 'Good morning'
    if (hour < 18) return 'Good afternoon'
    return 'Good evening'
  }

  const isQuietHours = () => {
    if (!profile.quiet_hours?.enabled) return false
    const now = new Date()
    const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    const start = profile.quiet_hours.start || '22:00'
    const end = profile.quiet_hours.end || '08:00'
    return currentTime >= start || currentTime <= end
  }

  const getActionSummary = (action: AgentAction): string => {
    return action.user_visible_summary || action.explanation || `${action.agent_name}: ${action.action_type}`
  }

  const getActionWhy = (action: AgentAction): string => {
    return action.user_visible_why || action.explanation || 'I handled this automatically based on your preferences'
  }

  const toggleActionExpand = (actionId: string) => {
    const newExpanded = new Set(expandedActions)
    if (newExpanded.has(actionId)) {
      newExpanded.delete(actionId)
    } else {
      newExpanded.add(actionId)
    }
    setExpandedActions(newExpanded)
  }

  const handleActionApprove = async (actionId: string) => {
    setLoading(true)
    try {
      const response = await fetch(`/api/actions/${actionId}/approve`, { method: 'POST' })
      if (!response.ok) throw new Error('Failed to approve')
      router.refresh()
    } catch (err: any) {
      alert(`Error: ${err.message || err}`)
    } finally {
      setLoading(false)
    }
  }

  const handleActionDeny = async (actionId: string) => {
    try {
      await fetch(`/api/actions/${actionId}/override`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Denied by user' }),
      })
      router.refresh()
    } catch (err: any) {
      alert(`Error: ${err.message || err}`)
    }
  }

  const handleActionUndo = async (actionId: string) => {
    if (!confirm('Undo this action? I\'ll attempt to revert it if possible.')) return
    try {
      await fetch(`/api/actions/${actionId}/override`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Undone by user' }),
      })
      router.refresh()
    } catch (err: any) {
      alert(`Error: ${err.message || err}`)
    }
  }

  const handleActionMarkWrong = async (actionId: string) => {
    try {
      await fetch(`/api/actions/${actionId}/override`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Marked as wrong by user' }),
      })
      router.refresh()
    } catch (err: any) {
      alert(`Error: ${err.message || err}`)
    }
  }

  const generateWeeklyRecapHandler = async () => {
    setLoading(true)
    try {
      const weekStart = new Date()
      weekStart.setDate(weekStart.getDate() - 7)
      
      const { data: weekActions } = await supabase
        .from('agent_actions')
        .select('action_type, status, user_visible_summary, explanation, created_at')
        .eq('user_id', user.id)
        .gte('created_at', weekStart.toISOString())
      
      const weeklyRecap = generateWeeklyRecap(weekActions || [])
      const recapText = formatWeeklyRecapText(weeklyRecap)
      setWeeklyRecapText(recapText)
      setShowWeeklyRecap(true)
    } catch (err: any) {
      alert(`Error generating weekly recap: ${err.message || err}`)
    } finally {
      setLoading(false)
    }
  }

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(weeklyRecapText)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      alert('Failed to copy to clipboard')
    }
  }

  return (
    <AppShell
      autopilotEnabled={autopilotEnabled}
      onRunClick={handleRunMyDay}
      isRunning={loading}
    >
      <div className="space-y-6 max-w-6xl mx-auto">
        {/* Assistant Briefing Card */}
        <Card className="border-0 shadow-lg">
          <CardHeader className="pb-4">
            <div className="flex items-start justify-between">
              <div>
                <CardTitle className="text-3xl font-light mb-2">
                  {getGreeting()}, {firstName}
                </CardTitle>
                <CardDescription className="text-base">
                  {stats.tasksHandled > 0 || stats.messagesHandled > 0 ? (
                    <>I handled {stats.tasksHandled} responsibilities and {stats.messagesHandled} messages today, saving you {formatTimeSaved(stats.timeSavedMinutes)}.</>
                  ) : (
                    <>Ready. Assign a responsibility and I will manage it.</>
                  )}
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Badge
                  variant={autopilotEnabled ? 'success' : 'secondary'}
                  className="gap-1.5"
                >
                  {autopilotEnabled ? (
                    <>
                      <Zap className="h-3 w-3" />
                      Autopilot ON
                    </>
                  ) : (
                    <>
                      <ZapOff className="h-3 w-3" />
                      Autopilot OFF
                    </>
                  )}
                </Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Primary Action */}
            <div className="flex gap-3">
              <Button
                onClick={handleRunMyDay}
                disabled={loading}
                size="lg"
                className="flex-1 h-12 text-base"
              >
                {loading ? (
                  <>
                    <RefreshCw className="mr-2 h-5 w-5 animate-spin" />
                    Handling your day...
                  </>
                ) : (
                  <>
                    <Play className="mr-2 h-5 w-5" />
                    Run My Day
                  </>
                )}
              </Button>
              <Button
                onClick={handleToggleAutopilot}
                variant={autopilotEnabled ? 'default' : 'outline'}
                size="lg"
                className="h-12"
              >
                {autopilotEnabled ? (
                  <>
                    <Zap className="mr-2 h-5 w-5" />
                    ON
                  </>
                ) : (
                  <>
                    <ZapOff className="mr-2 h-5 w-5" />
                    OFF
                  </>
                )}
              </Button>
            </div>

            {isQuietHours() && (
              <div className="rounded-lg border border-yellow-200 bg-yellow-50/50 p-3">
                <p className="text-sm text-yellow-800">🔕 Quiet hours active — I'm paused until {profile.quiet_hours?.end || '08:00'}</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Status Overview */}
        {(autopilotScore || backlogCount > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {autopilotScore && (
              <Card>
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm font-medium text-muted-foreground">Today's coverage</p>
                    <span className="text-2xl font-light">{autopilotScore.score}%</span>
                  </div>
                  <div className="w-full bg-muted rounded-full h-2 mb-2">
                    <div
                      className="bg-primary h-2 rounded-full transition-all duration-500"
                      style={{ width: `${autopilotScore.score}%` }}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {autopilotScore.completedActions} handled, {autopilotScore.needsUserActions} need your input
                  </p>
                </CardContent>
              </Card>
            )}

            {backlogCount > 0 && (
              <Card>
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm font-medium text-muted-foreground">Waiting for me</p>
                    <span className="text-2xl font-light">{backlogCount}</span>
                  </div>
                  <Button
                    onClick={handleRunMyDay}
                    disabled={loading}
                    variant="outline"
                    className="w-full mt-2"
                  >
                    Clear backlog
                  </Button>
                </CardContent>
              </Card>
            )}
          </div>
        )}

        {/* Today's Recap */}
        {dailyRecap.actionsHandled > 0 && (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-xl font-light">Today's recap</CardTitle>
                  <CardDescription>
                    I handled {dailyRecap.actionsHandled} responsibilities and saved you {dailyRecap.timeSaved}
                  </CardDescription>
                </div>
                {dailyRecap.topActions.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={generateWeeklyRecapHandler}
                    disabled={loading}
                  >
                    Weekly recap
                  </Button>
                )}
              </div>
            </CardHeader>
            {dailyRecap.topActions.length > 0 && (
              <CardContent>
                <div className="space-y-2">
                  {dailyRecap.topActions.slice(0, 3).map((action, i) => (
                    <div key={i} className="flex items-start gap-3 p-3 rounded-lg border bg-muted/30">
                      <Badge variant="outline" className="mt-0.5">#{i + 1}</Badge>
                      <div className="flex-1">
                        <p className="text-sm font-medium">{action.summary}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">{action.count}x by {action.agent_name}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            )}
          </Card>
        )}

        {/* Universal Command Input - Primary Interaction */}
        <Card className="border-0 shadow-lg">
          <CardHeader>
            <CardTitle className="text-xl font-light">Active responsibilities</CardTitle>
            <CardDescription>
              Tell me what you need and I'll execute it. No setup required.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCommandSubmit} className="space-y-4">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Mic className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                  <Input
                    value={command}
                    onChange={(e) => setCommand(e.target.value)}
                    placeholder="Build me a SaaS, Launch a landing page, Get clients, Handle my emails..."
                    className="pl-11 h-14 text-base"
                    disabled={commandLoading}
                  />
                </div>
                <Button 
                  type="submit" 
                  disabled={commandLoading || !command.trim()} 
                  size="lg" 
                  className="h-14 px-8"
                >
                  {commandLoading ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      Starting...
                    </>
                  ) : (
                    <>
                      <Play className="mr-2 h-5 w-5" />
                      Go
                    </>
                  )}
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {COMMAND_EXAMPLES.map((example, i) => (
                  <Button
                    key={i}
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setCommand(example)}
                    className="text-xs h-7"
                  >
                    {example}
                  </Button>
                ))}
              </div>
              {commandLoading && (
                <p className="text-sm text-muted-foreground flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Understood — I'm starting on this now...
                </p>
              )}
            </form>
          </CardContent>
        </Card>

        {/* Deliverables Overview (Zero-Config) */}
        {deliverables.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Shipped */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg font-light flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-green-600" />
                  Shipped
                </CardTitle>
                <CardDescription className="text-xs">
                  {deliverables.filter(d => d.status === 'shipped').length} delivered
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3 max-h-[400px] overflow-y-auto">
                  {deliverables
                    .filter(d => d.status === 'shipped')
                    .slice(0, 5)
                    .map((deliverable) => (
                      <div key={deliverable.id} className="p-3 rounded-lg border bg-muted/20">
                        <p className="text-sm font-medium mb-1">{deliverable.title}</p>
                        {deliverable.explanation && (
                          <p className="text-xs text-muted-foreground mb-2">{deliverable.explanation}</p>
                        )}
                        {deliverable.artifact_url && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => window.open(deliverable.artifact_url, '_blank')}
                            className="w-full text-xs h-7"
                          >
                            <Download className="h-3 w-3 mr-1" />
                            Download
                          </Button>
                        )}
                      </div>
                    ))}
                </div>
              </CardContent>
            </Card>

            {/* In Progress */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg font-light flex items-center gap-2">
                  <Clock className="h-5 w-5 text-blue-600" />
                  In Progress
                </CardTitle>
                <CardDescription className="text-xs">
                  {deliverables.filter(d => d.status === 'in_progress').length} working
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3 max-h-[400px] overflow-y-auto">
                  {deliverables
                    .filter(d => d.status === 'in_progress')
                    .slice(0, 5)
                    .map((deliverable) => (
                      <div key={deliverable.id} className="p-3 rounded-lg border bg-blue-50/50">
                        <p className="text-sm font-medium">{deliverable.title}</p>
                        {deliverable.explanation && (
                          <p className="text-xs text-muted-foreground mt-1">{deliverable.explanation}</p>
                        )}
                      </div>
                    ))}
                </div>
              </CardContent>
            </Card>

            {/* Needs You (Rare) */}
            <Card className={cn(
              deliverables.filter(d => d.status === 'needs_you').length > 0 && "border-2 border-yellow-300 bg-yellow-50/30"
            )}>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg font-light flex items-center gap-2">
                  <AlertCircle className="h-5 w-5 text-yellow-600" />
                  Needs You
                  {deliverables.filter(d => d.status === 'needs_you').length > 0 && (
                    <Badge variant="destructive" className="ml-2">
                      {deliverables.filter(d => d.status === 'needs_you').length}
                    </Badge>
                  )}
                </CardTitle>
                <CardDescription className="text-xs">
                  {deliverables.filter(d => d.status === 'needs_you').length === 0 ? (
                    "All clear. It is handled."
                  ) : (
                    `${deliverables.filter(d => d.status === 'needs_you').length} need${deliverables.filter(d => d.status === 'needs_you').length > 1 ? '' : 's'} your input`
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3 max-h-[400px] overflow-y-auto">
                  {deliverables.filter(d => d.status === 'needs_you').length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <CheckCircle2 className="h-10 w-10 mx-auto mb-2 opacity-30" />
                      <p className="text-xs">All clear</p>
                    </div>
                  ) : (
                    deliverables
                      .filter(d => d.status === 'needs_you')
                      .map((deliverable) => (
                        <div key={deliverable.id} className="p-3 rounded-lg border-2 border-yellow-300 bg-yellow-50/50">
                          <p className="text-sm font-medium mb-1">{deliverable.title}</p>
                          {deliverable.explanation && (
                            <p className="text-xs text-muted-foreground mb-2">{deliverable.explanation}</p>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            className="w-full text-xs h-7"
                            onClick={() => router.push('/projects')}
                          >
                            Review
                          </Button>
                        </div>
                      ))
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Action States */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* DONE */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg font-light flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-600" />
                Done
              </CardTitle>
              <CardDescription className="text-xs">
                {doneActions.length === 0 ? 'No responsibilities completed yet' : `${doneActions.length} completed today`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3 max-h-[600px] overflow-y-auto">
                {doneActions.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <CheckCircle2 className="h-12 w-12 mx-auto mb-3 opacity-30" />
                    <p className="text-sm">No responsibilities completed yet</p>
                    <p className="text-xs mt-1">Run your day to get started</p>
                  </div>
                ) : (
                  doneActions.map((action) => {
                    const isExpanded = expandedActions.has(action.id)
                    return (
                      <div key={action.id} className="p-4 rounded-lg border bg-muted/20 hover:bg-muted/40 transition-colors">
                        <div className="space-y-2">
                          <p className="text-sm font-medium">{getActionSummary(action)}</p>
                          <p className="text-xs text-muted-foreground">{getActionWhy(action)}</p>
                          <div className="flex items-center gap-2 pt-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => router.push('/activity')}
                              className="text-xs h-7"
                            >
                              View
                            </Button>
                            {action.undo_possible && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleActionUndo(action.id)}
                                className="text-xs h-7 text-orange-600 hover:text-orange-700"
                              >
                                Undo
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleActionMarkWrong(action.id)}
                              className="text-xs h-7 text-destructive"
                            >
                              Mark wrong
                            </Button>
                            {(action.input_data || action.output_data) && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => toggleActionExpand(action.id)}
                                className="text-xs h-7 ml-auto"
                              >
                                {isExpanded ? (
                                  <>
                                    <ChevronUp className="h-3 w-3 mr-1" />
                                    Less
                                  </>
                                ) : (
                                  <>
                                    <ChevronDown className="h-3 w-3 mr-1" />
                                    Details
                                  </>
                                )}
                              </Button>
                            )}
                          </div>
                          {isExpanded && (action.input_data || action.output_data) && (
                            <div className="mt-3 pt-3 border-t space-y-2">
                              {action.input_data && (
                                <div>
                                  <p className="text-xs font-medium text-muted-foreground mb-1">What I saw:</p>
                                  <pre className="text-xs p-2 rounded bg-muted overflow-auto max-h-32">
                                    {JSON.stringify(action.input_data, null, 2)}
                                  </pre>
                                </div>
                              )}
                              {action.output_data && (
                                <div>
                                  <p className="text-xs font-medium text-muted-foreground mb-1">What I did:</p>
                                  <pre className="text-xs p-2 rounded bg-muted overflow-auto max-h-32">
                                    {JSON.stringify(action.output_data, null, 2)}
                                  </pre>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </CardContent>
          </Card>

          {/* DOING */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg font-light flex items-center gap-2">
                <Clock className="h-5 w-5 text-blue-600" />
                Doing
              </CardTitle>
              <CardDescription className="text-xs">
                {doingActions.length === 0 ? 'Idle' : `${doingActions.length} in progress`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3 max-h-[600px] overflow-y-auto">
                {doingActions.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <Clock className="h-12 w-12 mx-auto mb-3 opacity-30" />
                    <p className="text-sm">Idle</p>
                    <p className="text-xs mt-1">Give me something to handle</p>
                  </div>
                ) : (
                  doingActions.map((action) => (
                    <div key={action.id} className="p-4 rounded-lg border bg-blue-50/50 border-blue-200/50">
                      <p className="text-sm font-medium">{getActionSummary(action)}</p>
                      <p className="text-xs text-muted-foreground mt-1">{getActionWhy(action)}</p>
                      <Badge variant="secondary" className="mt-2 text-xs capitalize">
                        {action.status}
                      </Badge>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          {/* NEEDS YOU */}
          <Card className={cn(
            needsYouActions.length > 0 && "border-2 border-yellow-300 bg-yellow-50/30"
          )}>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg font-light flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-yellow-600" />
                Needs You
                {needsYouActions.length > 0 && (
                  <Badge variant="destructive" className="ml-2">
                    {needsYouActions.length}
                  </Badge>
                )}
              </CardTitle>
              <CardDescription className="text-xs">
                {needsYouActions.length === 0 ? (
                  "All clear — I've got it handled"
                ) : (
                  `${needsYouActions.length} need${needsYouActions.length > 1 ? '' : 's'} your approval`
                )}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3 max-h-[600px] overflow-y-auto">
                {needsYouActions.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <CheckCircle2 className="h-12 w-12 mx-auto mb-3 opacity-30" />
                    <p className="text-sm">All clear</p>
                    <p className="text-xs mt-1">Handled</p>
                  </div>
                ) : (
                  <>
                    {needsYouActions.length > 0 && (
                      <div className="mb-3 p-3 rounded-lg bg-yellow-100/50 border border-yellow-200">
                        <p className="text-xs text-yellow-800">
                          <Info className="h-3 w-3 inline mr-1" />
                          These need your approval before I can proceed
                        </p>
                      </div>
                    )}
                    {needsYouActions.map((action) => (
                      <div key={action.id} className="p-4 rounded-lg border-2 border-yellow-300 bg-yellow-50/50">
                        <p className="text-sm font-medium mb-1">{getActionSummary(action)}</p>
                        <p className="text-xs text-muted-foreground mb-3">{getActionWhy(action)}</p>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            onClick={() => handleActionApprove(action.id)}
                            disabled={loading}
                            className="flex-1 text-xs h-8"
                          >
                            <Check className="h-3 w-3 mr-1" />
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => handleActionDeny(action.id)}
                            className="flex-1 text-xs h-8"
                          >
                            <XCircle className="h-3 w-3 mr-1" />
                            Deny
                          </Button>
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Onboarding Checklist */}
        {(!onboardingChecklist.connect_google || !onboardingChecklist.connect_slack || !onboardingChecklist.run_first_sync) && (
          <Card className="border-yellow-200 bg-yellow-50/30">
            <CardHeader>
              <CardTitle>Complete your setup</CardTitle>
              <CardDescription>Finish these steps to get the most out of me</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {!onboardingChecklist.connect_google && (
                <div className="flex items-center gap-3 p-3 rounded-lg border bg-background">
                  <div className="w-5 h-5 border-2 border-yellow-600 rounded" />
                  <div className="flex-1">
                    <p className="text-sm font-medium">Connect Google</p>
                    <Button
                      variant="link"
                      size="sm"
                      className="text-xs p-0 h-auto"
                      onClick={() => router.push('/settings')}
                    >
                      Go to Settings →
                    </Button>
                  </div>
                </div>
              )}
              {!onboardingChecklist.connect_slack && (
                <div className="flex items-center gap-3 p-3 rounded-lg border bg-background">
                  <div className="w-5 h-5 border-2 border-yellow-600 rounded" />
                  <div className="flex-1">
                    <p className="text-sm font-medium">Connect Slack</p>
                    <Button
                      variant="link"
                      size="sm"
                      className="text-xs p-0 h-auto"
                      onClick={() => router.push('/settings')}
                    >
                      Go to Settings →
                    </Button>
                  </div>
                </div>
              )}
              {onboardingChecklist.connect_google && !onboardingChecklist.run_first_sync && (
                <div className="flex items-center gap-3 p-3 rounded-lg border bg-background">
                  <div className="w-5 h-5 border-2 border-yellow-600 rounded" />
                  <div className="flex-1">
                    <p className="text-sm font-medium">Run first sync</p>
                    <Button
                      variant="link"
                      size="sm"
                      className="text-xs p-0 h-auto"
                      onClick={handleSyncNow}
                      disabled={loading}
                    >
                      Sync Now →
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Weekly Recap Modal */}
        {showWeeklyRecap && weeklyRecapText && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <Card className="max-w-2xl w-full max-h-[80vh] overflow-hidden flex flex-col">
              <CardHeader>
                <div className="flex justify-between items-start">
                  <CardTitle>Weekly Recap</CardTitle>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setShowWeeklyRecap(false)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="flex-1 overflow-y-auto">
                <pre className="whitespace-pre-wrap text-sm font-mono bg-muted p-4 rounded-lg">
                  {weeklyRecapText}
                </pre>
              </CardContent>
              <div className="p-6 pt-0 flex gap-3">
                <Button
                  onClick={copyToClipboard}
                  className="flex-1"
                >
                  {copied ? (
                    <>
                      <Check className="h-4 w-4 mr-2" />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 mr-2" />
                      Copy to Clipboard
                    </>
                  )}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setShowWeeklyRecap(false)}
                >
                  Close
                </Button>
              </div>
            </Card>
          </div>
        )}
      </div>
    </AppShell>
  )
}
