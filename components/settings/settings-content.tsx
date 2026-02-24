'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { AppShell } from '@/components/app/app-shell'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Settings as SettingsIcon,
  Mail,
  MessageSquare,
  CreditCard,
  Zap,
  Shield,
  Activity,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Loader2,
  ExternalLink,
  Globe,
} from 'lucide-react'
import type { User } from '@supabase/supabase-js'
import type { IdentityProfile, Permission } from '@/types/database'

interface SettingsContentProps {
  user: User
  profile: IdentityProfile
  connections: Array<{ provider: string; email: string | null; connected_at: string }>
  permissions: Permission[]
  subscription?: any
  plans?: Array<{ id: string; name: string; description: string | null; max_orchestrator_runs_per_day: number | null; max_actions_per_run: number | null; max_external_sends_per_run: number | null; stripe_price_id: string | null }>
  runsToday?: number
}

export function SettingsContent({
  user,
  profile: initialProfile,
  connections,
  permissions: initialPermissions,
  subscription: initialSubscription,
  plans = [],
  runsToday = 0,
}: SettingsContentProps) {
  const router = useRouter()
  const supabase = createClient()
  const [loading, setLoading] = useState(false)
  const [profile, setProfile] = useState(initialProfile)
  const [permissions, setPermissions] = useState(initialPermissions)
  const [subscription, setSubscription] = useState(initialSubscription)
  const [systemStatus, setSystemStatus] = useState<any>(null)
  const [statusLoading, setStatusLoading] = useState(true)
  const [upgradeLoading, setUpgradeLoading] = useState(false)
  const [browserHealth, setBrowserHealth] = useState<{ paired: boolean; lastIntrospectionAt: string | null; lastProofAt: string | null } | null>(null)
  const [browserHealthLoading, setBrowserHealthLoading] = useState(true)
  const [browserTestLoading, setBrowserTestLoading] = useState(false)
  const [delegationUrl, setDelegationUrl] = useState<string | null>(null)
  const [delegationCopied, setDelegationCopied] = useState(false)
  const [delegatedIntakes, setDelegatedIntakes] = useState<Array<{ id: string; responsibility_text: string; requester_name?: string; requester_email?: string; status: string; submitted_at: string }>>([])
  const [delegatedIntakesLoading, setDelegatedIntakesLoading] = useState(true)
  const [trustData, setTrustData] = useState<{
    reliability: { score: number | null; total: number; withoutIntervention: number; completed: number } | null
    recoveryCount: number
    decisionsCount: number
  } | null>(null)
  const [trustLoading, setTrustLoading] = useState(true)

  // Fetch browser health
  const fetchBrowserHealth = async () => {
    try {
      const res = await fetch('/api/browser/health')
      if (res.ok) {
        const data = await res.json()
        setBrowserHealth({ paired: !!data.paired, lastIntrospectionAt: data.lastIntrospectionAt ?? null, lastProofAt: data.lastProofAt ?? null })
      } else {
        setBrowserHealth({ paired: false, lastIntrospectionAt: null, lastProofAt: null })
      }
    } catch {
      setBrowserHealth({ paired: false, lastIntrospectionAt: null, lastProofAt: null })
    } finally {
      setBrowserHealthLoading(false)
    }
  }

  useEffect(() => {
    fetchBrowserHealth()
  }, [])

  // Fetch system status
  useEffect(() => {
    const fetchStatus = async () => {
      try {
        const response = await fetch('/api/system/status')
        if (response.ok) {
          const data = await response.json()
          setSystemStatus(data)
        }
      } catch (err) {
        console.error('Failed to fetch system status:', err)
      } finally {
        setStatusLoading(false)
      }
    }

    fetchStatus()
    const interval = setInterval(fetchStatus, 30000)
    return () => clearInterval(interval)
  }, [])

  // Fetch delegated intakes
  useEffect(() => {
    const fetchIntakes = async () => {
      setDelegatedIntakesLoading(true)
      try {
        const res = await fetch('/api/delegation/intakes')
        if (res.ok) {
          const { intakes } = await res.json()
          setDelegatedIntakes(intakes || [])
        }
      } catch {
        setDelegatedIntakes([])
      } finally {
        setDelegatedIntakesLoading(false)
      }
    }
    fetchIntakes()
  }, [])

  // Fetch trust data (reliability, recovery history, decisions)
  useEffect(() => {
    const fetchTrust = async () => {
      setTrustLoading(true)
      try {
        const [relRes, recRes, decRes] = await Promise.all([
          fetch('/api/trust/reliability'),
          fetch('/api/trust/recovery-history?limit=5'),
          fetch('/api/trust/decisions?limit=5'),
        ])
        const rel = relRes.ok ? await relRes.json() : null
        const rec = recRes.ok ? await recRes.json() : { reports: [] }
        const dec = decRes.ok ? await decRes.json() : { decisions: [] }
        setTrustData({
          reliability: rel,
          recoveryCount: (rec.reports || []).length,
          decisionsCount: (dec.decisions || []).length,
        })
      } catch {
        setTrustData(null)
      } finally {
        setTrustLoading(false)
      }
    }
    fetchTrust()
  }, [])

  const handleConnectGoogle = async () => {
    try {
      const response = await fetch('/api/auth/google')
      const data = await response.json()
      if (data.authUrl) {
        window.location.href = data.authUrl
      }
    } catch (err) {
      alert(`Error: ${err}`)
    }
  }

  const handleConnectSlack = async () => {
    try {
      const response = await fetch('/api/auth/slack')
      const data = await response.json()
      if (data.authUrl) {
        window.location.href = data.authUrl
      }
    } catch (err) {
      alert(`Error: ${err}`)
    }
  }

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      const { error } = await supabase
        .from('identity_profiles')
        .update(profile)
        .eq('user_id', user.id)

      if (error) throw error

      router.refresh()
      alert('Profile updated successfully')
    } catch (err: any) {
      alert(`Error: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  const handleUpgrade = async (planId: string) => {
    setUpgradeLoading(true)
    try {
      const response = await fetch('/api/stripe/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId }),
      })

      const data = await response.json()

      if (data.url) {
        window.location.href = data.url
      } else {
        throw new Error(data.error || 'Failed to create checkout session')
      }
    } catch (err: any) {
      alert(`Error: ${err.message || err}`)
      setUpgradeLoading(false)
    }
  }

  const handleManageBilling = async () => {
    setUpgradeLoading(true)
    try {
      const response = await fetch('/api/stripe/create-portal', {
        method: 'POST',
      })

      const data = await response.json()

      if (data.url) {
        window.location.href = data.url
      } else {
        throw new Error(data.error || 'Failed to create portal session')
      }
    } catch (err: any) {
      alert(`Error: ${err.message || err}`)
    } finally {
      setUpgradeLoading(false)
    }
  }

  const handleReactivate = async () => {
    await handleUpgrade('pro')
  }

  const handleUpdatePermission = async (actionType: string, level: 'auto' | 'approval' | 'forbidden') => {
    setLoading(true)

    try {
      const { error } = await supabase
        .from('permissions')
        .upsert({
          user_id: user.id,
          action_type: actionType,
          permission_level: level,
        }, {
          onConflict: 'user_id,action_type',
        })

      if (error) throw error

      setPermissions(prev =>
        prev.some(p => p.action_type === actionType)
          ? prev.map(p => p.action_type === actionType ? { ...p, permission_level: level } : p)
          : [...prev, { id: '', user_id: user.id, action_type: actionType, permission_level: level, conditions: {}, created_at: '', updated_at: '' }]
      )

      router.refresh()
    } catch (err: any) {
      alert(`Error: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  const getStatusBadge = (status: string) => {
    const variants: Record<string, 'success' | 'destructive' | 'warning' | 'secondary'> = {
      'active': 'success',
      'trialing': 'success',
      'past_due': 'destructive',
      'unpaid': 'destructive',
      'canceled': 'warning',
      'completed': 'success',
      'failed': 'destructive',
      'exceeded_budget': 'warning',
    }
    return variants[status] || 'secondary'
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-light">Settings</h1>
          <p className="text-muted-foreground mt-1">Configure how I work for you</p>
        </div>

        <Tabs defaultValue="assistant" className="space-y-6">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="assistant">Assistant</TabsTrigger>
            <TabsTrigger value="integrations">Integrations</TabsTrigger>
            <TabsTrigger value="subscription">Subscription</TabsTrigger>
            <TabsTrigger value="system">System</TabsTrigger>
          </TabsList>

          {/* Assistant Tab */}
          <TabsContent value="assistant" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-xl font-light">Assistant Preferences</CardTitle>
                <CardDescription>Train me to work the way you prefer</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleUpdateProfile} className="space-y-6">
                  <div className="space-y-2">
                    <Label htmlFor="tone">Tone</Label>
                    <select
                      id="tone"
                      value={profile.tone}
                      onChange={(e) => setProfile({ ...profile, tone: e.target.value })}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    >
                      <option value="professional">Professional</option>
                      <option value="casual">Casual</option>
                      <option value="friendly">Friendly</option>
                      <option value="formal">Formal</option>
                    </select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="communication_style">Communication Style</Label>
                    <select
                      id="communication_style"
                      value={profile.communication_style || 'direct'}
                      onChange={(e) => setProfile({ ...profile, communication_style: e.target.value })}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    >
                      <option value="direct">Direct</option>
                      <option value="concise">Concise</option>
                      <option value="detailed">Detailed</option>
                      <option value="empathetic">Empathetic</option>
                    </select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="risk_tolerance">Risk Tolerance</Label>
                    <select
                      id="risk_tolerance"
                      value={profile.risk_tolerance}
                      onChange={(e) => setProfile({ ...profile, risk_tolerance: e.target.value })}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    >
                      <option value="low">Low - Always ask first</option>
                      <option value="medium">Medium - Ask for important decisions</option>
                      <option value="high">High - Take action, explain later</option>
                    </select>
                  </div>

                  <div className="space-y-2">
                    <Label>Working Hours</Label>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="start_time" className="text-xs">Start Time</Label>
                        <Input
                          id="start_time"
                          type="time"
                          value={profile.working_hours?.start || '09:00'}
                          onChange={(e) => setProfile({
                            ...profile,
                            working_hours: { ...profile.working_hours || { start: '09:00', end: '17:00', timezone: 'UTC' }, start: e.target.value }
                          })}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="end_time" className="text-xs">End Time</Label>
                        <Input
                          id="end_time"
                          type="time"
                          value={profile.working_hours?.end || '17:00'}
                          onChange={(e) => setProfile({
                            ...profile,
                            working_hours: { ...profile.working_hours || { start: '09:00', end: '17:00', timezone: 'UTC' }, end: e.target.value }
                          })}
                        />
                      </div>
                    </div>
                  </div>

                  <Button type="submit" disabled={loading}>
                    {loading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      'Save Changes'
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-xl font-light">Delegation Link</CardTitle>
                <CardDescription>
                  Share this link. Non-users can assign responsibilities to your system.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  variant="outline"
                  onClick={async () => {
                    const res = await fetch('/api/delegation/link', { method: 'POST' })
                    if (res.ok) {
                      const { url } = await res.json()
                      setDelegationUrl(url)
                      await navigator.clipboard.writeText(url)
                      setDelegationCopied(true)
                      setTimeout(() => setDelegationCopied(false), 2000)
                    }
                  }}
                >
                  {delegationCopied ? 'Copied' : 'Get link'}
                </Button>
                {delegationUrl && (
                  <p className="text-sm text-muted-foreground mt-2 break-all">{delegationUrl}</p>
                )}
                <div className="mt-4">
                  <p className="text-sm font-medium mb-2">Delegated requests</p>
                  {delegatedIntakesLoading ? (
                    <p className="text-xs text-muted-foreground">Loading...</p>
                  ) : delegatedIntakes.filter(i => i.status === 'pending').length === 0 ? (
                    <p className="text-xs text-muted-foreground">No pending requests</p>
                  ) : (
                    <div className="space-y-2">
                      {delegatedIntakes.filter(i => i.status === 'pending').map((i) => (
                        <div key={i.id} className="p-3 rounded border text-sm">
                          <p className="font-medium">{i.responsibility_text}</p>
                          {(i.requester_name || i.requester_email) && (
                            <p className="text-xs text-muted-foreground mt-1">
                              {[i.requester_name, i.requester_email].filter(Boolean).join(' — ')}
                            </p>
                          )}
                          <div className="flex gap-2 mt-2">
                            <Button
                              size="sm"
                              onClick={async () => {
                                const res = await fetch(`/api/delegation/intakes/${i.id}/approve`, { method: 'POST' })
                                if (res.ok) {
                                  const { goalId } = await res.json()
                                  setDelegatedIntakes(prev => prev.map(x => x.id === i.id ? { ...x, status: 'accepted' } : x))
                                  if (goalId) router.push(`/app?goalId=${goalId}`)
                                }
                              }}
                            >
                              Approve & Execute
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={async () => {
                                const res = await fetch(`/api/delegation/intakes/${i.id}/decline`, { method: 'POST' })
                                if (res.ok) setDelegatedIntakes(prev => prev.map(x => x.id === i.id ? { ...x, status: 'declined' } : x))
                              }}
                            >
                              Decline
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-xl font-light">Permissions</CardTitle>
                <CardDescription>Control what I can handle automatically</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {[
                  { type: 'email_reply', label: 'Email Replies' },
                  { type: 'calendar_accept', label: 'Calendar Accept/Reject' },
                  { type: 'task_create', label: 'Task Creation' },
                ].map(({ type, label }) => {
                  const permission = permissions.find(p => p.action_type === type)
                  const level = permission?.permission_level || 'approval'

                  return (
                    <div key={type} className="flex justify-between items-center p-4 rounded-lg border">
                      <div>
                        <p className="font-medium">{label}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {level === 'auto' && 'Automatically execute'}
                          {level === 'approval' && 'Require approval first'}
                          {level === 'forbidden' && 'Never execute'}
                        </p>
                      </div>
                      <select
                        value={level}
                        onChange={(e) => handleUpdatePermission(type, e.target.value as any)}
                        disabled={loading}
                        className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm"
                      >
                        <option value="forbidden">Forbidden</option>
                        <option value="approval">Approval</option>
                        <option value="auto">Auto</option>
                      </select>
                    </div>
                  )
                })}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Integrations Tab */}
          <TabsContent value="integrations" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-xl font-light">Connected Accounts</CardTitle>
                <CardDescription>Where I can help you</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex justify-between items-center p-4 rounded-lg border">
                  <div className="flex items-center gap-3">
                    <Mail className="h-5 w-5 text-muted-foreground" />
                    <div>
                      <p className="font-medium">Google (Gmail + Calendar)</p>
                      <p className="text-sm text-muted-foreground">
                        {connections.find(c => c.provider === 'google')?.email || 'Not connected'}
                      </p>
                    </div>
                  </div>
                  {connections.find(c => c.provider === 'google') ? (
                    <Badge variant="success">Connected</Badge>
                  ) : (
                    <Button onClick={handleConnectGoogle} size="sm">
                      Connect
                    </Button>
                  )}
                </div>

                <div className="flex justify-between items-center p-4 rounded-lg border">
                  <div className="flex items-center gap-3">
                    <MessageSquare className="h-5 w-5 text-muted-foreground" />
                    <div>
                      <p className="font-medium">Slack</p>
                      <p className="text-sm text-muted-foreground">
                        {connections.find(c => c.provider === 'slack')?.email || 'Not connected'}
                      </p>
                    </div>
                  </div>
                  {connections.find(c => c.provider === 'slack') ? (
                    <Badge variant="success">Connected</Badge>
                  ) : (
                    <Button onClick={handleConnectSlack} size="sm" variant="outline">
                      Connect
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-xl font-light flex items-center gap-2">
                  <Globe className="h-5 w-5" />
                  Browser
                </CardTitle>
                <CardDescription>Chrome extension pairing and page introspection for browser tasks</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {browserHealthLoading ? (
                  <Skeleton className="h-20 w-full" />
                ) : (
                  <>
                    <div className="flex justify-between items-center p-4 rounded-lg border">
                      <div>
                        <p className="font-medium">Pairing status</p>
                        <p className="text-sm text-muted-foreground">
                          {browserHealth?.paired ? 'Extension paired' : 'Not paired'}
                        </p>
                      </div>
                      {browserHealth?.paired ? (
                        <Badge variant="success">Paired</Badge>
                      ) : (
                        <Badge variant="secondary">Not paired</Badge>
                      )}
                    </div>
                    {browserHealth?.lastIntrospectionAt && (
                      <div className="flex justify-between items-center p-4 rounded-lg border">
                        <p className="font-medium">Last introspection</p>
                        <p className="text-sm text-muted-foreground">
                          {new Date(browserHealth.lastIntrospectionAt).toLocaleString()}
                        </p>
                      </div>
                    )}
                    {browserHealth?.lastProofAt && (
                      <div className="flex justify-between items-center p-4 rounded-lg border">
                        <p className="font-medium">Last proof</p>
                        <p className="text-sm text-muted-foreground">
                          {new Date(browserHealth.lastProofAt).toLocaleString()}
                        </p>
                      </div>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={browserTestLoading}
                      onClick={async () => {
                        setBrowserTestLoading(true)
                        try {
                          await fetchBrowserHealth()
                        } finally {
                          setBrowserTestLoading(false)
                        }
                      }}
                    >
                      {browserTestLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Test Browser Connection'}
                    </Button>
                  </>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Subscription Tab */}
          <TabsContent value="subscription" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-xl font-light">Subscription</CardTitle>
                <CardDescription>Your plan and billing</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {subscription ? (
                  <>
                    <div className={`p-6 rounded-lg border ${
                      subscription.status === 'past_due' || subscription.status === 'unpaid'
                        ? 'bg-destructive/10 border-destructive'
                        : subscription.status === 'canceled'
                        ? 'bg-warning/10 border-warning'
                        : 'bg-muted/50'
                    }`}>
                      <div className="flex justify-between items-start mb-4">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <h3 className="text-lg font-semibold">
                              {subscription.subscription_plans?.name || 'Free'} Plan
                            </h3>
                            <Badge variant={getStatusBadge(subscription.status)}>
                              {subscription.status}
                            </Badge>
                          </div>
                          <p className="text-sm text-muted-foreground">
                            {subscription.subscription_plans?.description || 'Basic features'}
                          </p>
                        </div>
                      </div>

                      <Separator className="my-4" />

                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Runs today:</span>
                          <span className="font-medium">
                            {runsToday} / {subscription.subscription_plans?.max_orchestrator_runs_per_day === null ? '∞' : subscription.subscription_plans?.max_orchestrator_runs_per_day || 1}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Max actions per run:</span>
                          <span className="font-medium">{subscription.subscription_plans?.max_actions_per_run || 10}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Max sends per run:</span>
                          <span className="font-medium">{subscription.subscription_plans?.max_external_sends_per_run || 3}</span>
                        </div>
                        {subscription.current_period_end && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">
                              {subscription.status === 'canceled' ? 'Ends' : 'Renews'}:
                            </span>
                            <span className="font-medium">
                              {new Date(subscription.current_period_end).toLocaleDateString()}
                            </span>
                          </div>
                        )}
                      </div>

                      {subscription.status === 'past_due' || subscription.status === 'unpaid' ? (
                        <div className="mt-4 space-y-3">
                          <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20">
                            <p className="text-sm font-medium text-destructive mb-1">Payment Issue</p>
                            <p className="text-xs text-destructive/80">
                              Your subscription payment failed. Please update your payment method.
                            </p>
                          </div>
                          <Button
                            onClick={handleManageBilling}
                            disabled={upgradeLoading}
                            variant="destructive"
                            className="w-full"
                          >
                            {upgradeLoading ? (
                              <>
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                Loading...
                              </>
                            ) : (
                              <>
                                <CreditCard className="mr-2 h-4 w-4" />
                                Fix Payment
                              </>
                            )}
                          </Button>
                        </div>
                      ) : subscription.status === 'canceled' ? (
                        <div className="mt-4 space-y-3">
                          {subscription.current_period_end && new Date(subscription.current_period_end) > new Date() ? (
                            <div className="p-3 rounded-lg bg-warning/10 border border-warning/20">
                              <p className="text-sm font-medium text-warning mb-1">Subscription Ending</p>
                              <p className="text-xs text-warning/80">
                                Your Pro subscription will end on {new Date(subscription.current_period_end).toLocaleDateString()}.
                              </p>
                            </div>
                          ) : (
                            <div className="p-3 rounded-lg bg-muted">
                              <p className="text-sm font-medium mb-1">Subscription Ended</p>
                              <p className="text-xs text-muted-foreground">
                                Your Pro subscription has ended. Upgrade to restore full access.
                              </p>
                            </div>
                          )}
                          <Button
                            onClick={handleReactivate}
                            disabled={upgradeLoading}
                            className="w-full"
                          >
                            {upgradeLoading ? (
                              <>
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                Loading...
                              </>
                            ) : (
                              'Reactivate Pro'
                            )}
                          </Button>
                        </div>
                      ) : subscription.plan_id === 'free' ? (
                        <Button
                          onClick={() => handleUpgrade('pro')}
                          disabled={upgradeLoading}
                          className="w-full mt-4"
                        >
                          {upgradeLoading ? (
                            <>
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                              Loading...
                            </>
                          ) : (
                            'Upgrade to Pro'
                          )}
                        </Button>
                      ) : subscription.stripe_subscription_id ? (
                        <Button
                          onClick={handleManageBilling}
                          disabled={upgradeLoading}
                          variant="outline"
                          className="w-full mt-4"
                        >
                          {upgradeLoading ? (
                            <>
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                              Loading...
                            </>
                          ) : (
                            <>
                              <ExternalLink className="mr-2 h-4 w-4" />
                              Manage Billing
                            </>
                          )}
                        </Button>
                      ) : null}
                    </div>

                    {subscription.plan_id === 'free' && (
                      <Card>
                        <CardHeader>
                          <CardTitle className="text-lg">Upgrade to Pro</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <ul className="space-y-2 text-sm">
                            <li className="flex items-center gap-2">
                              <CheckCircle2 className="h-4 w-4 text-primary" />
                              Unlimited orchestrator runs
                            </li>
                            <li className="flex items-center gap-2">
                              <CheckCircle2 className="h-4 w-4 text-primary" />
                              25 actions per run (vs 10)
                            </li>
                            <li className="flex items-center gap-2">
                              <CheckCircle2 className="h-4 w-4 text-primary" />
                              10 external sends per run (vs 3)
                            </li>
                            <li className="flex items-center gap-2">
                              <CheckCircle2 className="h-4 w-4 text-primary" />
                              Full Autopilot mode access
                            </li>
                          </ul>
                        </CardContent>
                      </Card>
                    )}
                  </>
                ) : (
                  <div className="p-6 rounded-lg border bg-muted/50">
                    <p className="text-sm text-muted-foreground mb-4">Free Plan (default)</p>
                    <Button
                      onClick={() => handleUpgrade('pro')}
                      disabled={upgradeLoading}
                      className="w-full"
                    >
                      {upgradeLoading ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Loading...
                        </>
                      ) : (
                        'Upgrade to Pro'
                      )}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* System Tab */}
          <TabsContent value="system" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-xl font-light">Trust</CardTitle>
                <CardDescription>Reliability metrics and decision transparency</CardDescription>
              </CardHeader>
              <CardContent>
                {trustLoading ? (
                  <Skeleton className="h-24 w-full" />
                ) : trustData ? (
                  <div className="space-y-4">
                    {trustData.reliability && (
                      <div className="p-4 rounded-lg border">
                        <p className="font-medium mb-1">Reliability Score</p>
                        <p className="text-sm text-muted-foreground">
                          {trustData.reliability.total === 0
                            ? 'No completed responsibilities yet'
                            : `${trustData.reliability.withoutIntervention} of ${trustData.reliability.total} completed without your intervention`}
                          {trustData.reliability.score != null && trustData.reliability.total > 0 && (
                            <> ({trustData.reliability.score}%)</>
                          )}
                        </p>
                      </div>
                    )}
                    <div className="p-4 rounded-lg border">
                      <p className="font-medium mb-1">Recovery History</p>
                      <p className="text-sm text-muted-foreground">
                        {trustData.recoveryCount === 0
                          ? 'No recovery events yet'
                          : `${trustData.recoveryCount} recovery event${trustData.recoveryCount === 1 ? '' : 's'} recorded`}
                      </p>
                      {trustData.recoveryCount > 0 && (
                        <a
                          href="/api/trust/recovery-history"
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-primary hover:underline mt-1 inline-block"
                        >
                          View details
                        </a>
                      )}
                    </div>
                    <div className="p-4 rounded-lg border">
                      <p className="font-medium mb-1">Decision Transparency</p>
                      <p className="text-sm text-muted-foreground">
                        {trustData.decisionsCount === 0
                          ? 'No recorded decisions yet'
                          : `${trustData.decisionsCount} action${trustData.decisionsCount === 1 ? '' : 's'} with reasoning logged`}
                      </p>
                      {trustData.decisionsCount > 0 && (
                        <a
                          href="/api/trust/decisions"
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-primary hover:underline mt-1 inline-block"
                        >
                          View decisions
                        </a>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">Unable to load trust data</p>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-xl font-light">System Status</CardTitle>
                <CardDescription>How I'm doing</CardDescription>
              </CardHeader>
              <CardContent>
                {statusLoading ? (
                  <div className="space-y-4">
                    <Skeleton className="h-20 w-full" />
                    <Skeleton className="h-20 w-full" />
                    <Skeleton className="h-20 w-full" />
                  </div>
                ) : systemStatus ? (
                  <div className="space-y-4">
                    {/* Orchestrator */}
                    <div className="p-4 rounded-lg border">
                      <div className="flex justify-between items-start mb-2">
                        <div>
                          <p className="font-medium">Orchestrator</p>
                          <p className="text-sm text-muted-foreground">
                            Last run: {systemStatus.orchestrator.lastRun 
                              ? new Date(systemStatus.orchestrator.lastRun).toLocaleString()
                              : 'Never'}
                          </p>
                        </div>
                        <Badge variant={getStatusBadge(systemStatus.orchestrator.lastStatus || 'never')}>
                          {systemStatus.orchestrator.lastStatus === 'completed' ? '✓ OK' :
                           systemStatus.orchestrator.lastStatus === 'failed' ? '✗ Failed' :
                           systemStatus.orchestrator.lastStatus === 'exceeded_budget' ? '⚠ Budget' :
                           systemStatus.orchestrator.lastStatus === 'running' ? '⟳ Running' : 'Never run'}
                        </Badge>
                      </div>
                      {systemStatus.orchestrator.lastRun && (
                        <p className="text-xs text-muted-foreground mt-2">
                          {systemStatus.orchestrator.actionsExecuted} executed, {systemStatus.orchestrator.actionsNeedsUser} queued
                        </p>
                      )}
                    </div>

                    {/* Integrations */}
                    {[
                      { key: 'gmail', label: 'Gmail', icon: Mail },
                      { key: 'calendar', label: 'Calendar', icon: Activity },
                      { key: 'slack', label: 'Slack', icon: MessageSquare },
                    ].map(({ key, label, icon: Icon }) => {
                      const status = systemStatus[key]
                      return (
                        <div key={key} className="p-4 rounded-lg border">
                          <div className="flex justify-between items-start">
                            <div className="flex items-center gap-3">
                              <Icon className="h-5 w-5 text-muted-foreground" />
                              <div>
                                <p className="font-medium">{label}</p>
                                <p className="text-sm text-muted-foreground">
                                  {status.connected ? (
                                    <>Last sync: {status.lastSync 
                                      ? new Date(status.lastSync).toLocaleString()
                                      : 'No activity'}</>
                                  ) : (
                                    'Not connected'
                                  )}
                                </p>
                              </div>
                            </div>
                            <Badge variant={status.connected ? 'success' : 'secondary'}>
                              {status.connected ? (
                                <>
                                  <CheckCircle2 className="h-3 w-3 mr-1" />
                                  Connected
                                </>
                              ) : (
                                <>
                                  <XCircle className="h-3 w-3 mr-1" />
                                  Disconnected
                                </>
                              )}
                            </Badge>
                          </div>
                        </div>
                      )
                    })}

                    {/* Last Error */}
                    {systemStatus.lastError && (
                      <div className="p-4 rounded-lg border border-destructive bg-destructive/10">
                        <div className="flex items-start gap-2">
                          <AlertCircle className="h-5 w-5 text-destructive mt-0.5" />
                          <div className="flex-1">
                            <p className="text-sm font-medium text-destructive mb-1">Last Error</p>
                            <p className="text-xs text-destructive/80">{systemStatus.lastError.message}</p>
                            <p className="text-xs text-destructive/60 mt-1">
                              {new Date(systemStatus.lastError.timestamp).toLocaleString()}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">Unable to load status</p>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </AppShell>
  )
}
