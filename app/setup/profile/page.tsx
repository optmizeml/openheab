'use client'

/**
 * Operational Profile v2
 * Premium setup flow. Real personalization. < 60 seconds.
 * Sections: How you operate | How I should act | What matters most
 */

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { AppShell } from '@/components/app/app-shell'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ChevronUp, ChevronDown, Loader2 } from 'lucide-react'

const ROLE_OPTIONS = [
  { id: 'student', label: 'Student' },
  { id: 'founder', label: 'Founder' },
  { id: 'employee', label: 'Employee' },
  { id: 'creator', label: 'Creator' },
  { id: 'other', label: 'Other' },
]

const PRIORITY_OPTIONS = ['Money', 'Time', 'Health', 'Relationships', 'Compliance']

const COMMUNICATION_STYLES = [
  { id: 'direct', label: 'Direct' },
  { id: 'warm', label: 'Warm' },
  { id: 'concise', label: 'Concise' },
  { id: 'detailed', label: 'Detailed' },
]

const RISK_OPTIONS = [
  { id: 'low', label: 'Low — always ask first' },
  { id: 'medium', label: 'Medium — ask for important decisions' },
  { id: 'high', label: 'High — act, explain later' },
]

const APPROVAL_OPTIONS = [
  { id: 'payments', label: 'Always confirm payments' },
  { id: 'draft_messages', label: 'Draft messages before sending' },
]

export default function OperationalProfilePage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [role, setRole] = useState<string>('')
  const [primaryGoals, setPrimaryGoals] = useState<string>('')
  const [commonTools, setCommonTools] = useState<string>('')
  const [workingDays, setWorkingDays] = useState<number[]>([1, 2, 3, 4, 5])
  const [startTime, setStartTime] = useState('09:00')
  const [endTime, setEndTime] = useState('17:00')
  const [timezone, setTimezone] = useState('')
  const [communicationStyle, setCommunicationStyle] = useState('direct')
  const [riskTolerance, setRiskTolerance] = useState('medium')
  const [approvals, setApprovals] = useState<string[]>(['payments'])
  const [priorities, setPriorities] = useState<string[]>(PRIORITY_OPTIONS.slice())

  useEffect(() => {
    setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
  }, [])

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch('/api/profile')
        if (res.ok) {
          const p = await res.json()
          setRole(p.top_context?.role || '')
          setPrimaryGoals((p.top_context?.primary_goals || []).join(', '))
          setCommonTools((p.top_context?.common_tools || []).join(', '))
          setWorkingDays(p.working_hours?.days || [1, 2, 3, 4, 5])
          setStartTime(p.working_hours?.start || '09:00')
          setEndTime(p.working_hours?.end || '17:00')
          setTimezone(p.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
          setCommunicationStyle(p.communication_style || 'direct')
          setRiskTolerance(p.risk_tolerance || 'medium')
          setApprovals(p.approval_policy?.payments ? ['payments'] : [])
          const saved = p.priorities_ranked || PRIORITY_OPTIONS.slice()
          setPriorities(saved.length === 5 ? saved : PRIORITY_OPTIONS.slice())
        }
      } catch {
        // use defaults
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  const toggleDay = (d: number) => {
    setWorkingDays((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort((a, b) => a - b)
    )
  }

  const movePriority = (index: number, dir: 'up' | 'down') => {
    const next = [...priorities]
    const j = dir === 'up' ? index - 1 : index + 1
    if (j < 0 || j >= next.length) return
    ;[next[index], next[j]] = [next[j], next[index]]
    setPriorities(next)
  }

  const toggleApproval = (id: string) => {
    setApprovals((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const payload = {
        top_context: {
          role: role || undefined,
          primary_goals: primaryGoals.split(',').map((s) => s.trim()).filter(Boolean),
          common_tools: commonTools.split(',').map((s) => s.trim()).filter(Boolean),
        },
        working_hours: { days: workingDays, start: startTime, end: endTime },
        timezone: timezone || 'UTC',
        communication_style: communicationStyle,
        risk_tolerance: riskTolerance,
        approval_policy: { payments: approvals.includes('payments'), browser: 'mode', connectors: 'jit' },
        priorities_ranked: priorities,
      }
      const res = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error(await res.text())
      router.push('/app?firstTask=true')
    } catch (e) {
      alert(String(e))
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-slate-600">Loading...</p>
      </div>
    )
  }

  return (
    <AppShell autopilotEnabled={false} onRunClick={() => {}} isRunning={false}>
      <div className="max-w-2xl mx-auto py-8 px-4">
        <h1 className="text-2xl font-light text-slate-900 mb-2">Operational Profile</h1>
        <p className="text-slate-600 mb-8">
          Configure how I operate. Complete in under a minute.
        </p>

        {/* 1. How you operate */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-base font-medium">How you operate</CardTitle>
            <CardDescription>Role, goals, working hours, timezone</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label className="text-sm">Role</Label>
              <div className="flex flex-wrap gap-2 mt-2">
                {ROLE_OPTIONS.map((o) => (
                  <Button
                    key={o.id}
                    variant={role === o.id ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setRole(o.id)}
                  >
                    {o.label}
                  </Button>
                ))}
              </div>
            </div>
            <div>
              <Label htmlFor="goals" className="text-sm">Primary goals (comma-separated)</Label>
              <Input
                id="goals"
                value={primaryGoals}
                onChange={(e) => setPrimaryGoals(e.target.value)}
                placeholder="e.g. Grow clients, Ship product"
                className="mt-2"
              />
            </div>
            <div>
              <Label htmlFor="tools" className="text-sm">Common tools (comma-separated)</Label>
              <Input
                id="tools"
                value={commonTools}
                onChange={(e) => setCommonTools(e.target.value)}
                placeholder="e.g. Gmail, Calendar, Notion, Slack"
                className="mt-2"
              />
            </div>
            <div>
              <Label className="text-sm">Working days</Label>
              <div className="flex gap-2 mt-2">
                {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                  <Checkbox
                    key={d}
                    id={`day-${d}`}
                    checked={workingDays.includes(d)}
                    onCheckedChange={() => toggleDay(d)}
                  />
                ))}
              </div>
              <p className="text-xs text-muted-foreground mt-1">Mon–Sun</p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="start" className="text-sm">Start</Label>
                <Input id="start" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="mt-2" />
              </div>
              <div>
                <Label htmlFor="end" className="text-sm">End</Label>
                <Input id="end" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="mt-2" />
              </div>
            </div>
            <div>
              <Label htmlFor="tz" className="text-sm">Timezone</Label>
              <Input id="tz" value={timezone} onChange={(e) => setTimezone(e.target.value)} className="mt-2" />
            </div>
          </CardContent>
        </Card>

        {/* 2. How I should act */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-base font-medium">How I should act</CardTitle>
            <CardDescription>Style, risk, approvals</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label className="text-sm">Communication style</Label>
              <div className="flex flex-wrap gap-2 mt-2">
                {COMMUNICATION_STYLES.map((o) => (
                  <Button
                    key={o.id}
                    variant={communicationStyle === o.id ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setCommunicationStyle(o.id)}
                  >
                    {o.label}
                  </Button>
                ))}
              </div>
            </div>
            <div>
              <Label className="text-sm">Risk tolerance</Label>
              <div className="space-y-2 mt-2">
                {RISK_OPTIONS.map((o) => (
                  <div key={o.id} className="flex items-center gap-2">
                    <Checkbox
                      id={o.id}
                      checked={riskTolerance === o.id}
                      onCheckedChange={() => setRiskTolerance(o.id)}
                    />
                    <Label htmlFor={o.id} className="font-normal text-sm">{o.label}</Label>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <Label className="text-sm">Approval rules</Label>
              <div className="space-y-2 mt-2">
                {APPROVAL_OPTIONS.map((o) => (
                  <div key={o.id} className="flex items-center gap-2">
                    <Checkbox
                      id={o.id}
                      checked={approvals.includes(o.id)}
                      onCheckedChange={() => toggleApproval(o.id)}
                    />
                    <Label htmlFor={o.id} className="font-normal text-sm">{o.label}</Label>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 3. What matters most */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-base font-medium">What matters most</CardTitle>
            <CardDescription>Rank these five (highest first)</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {priorities.map((p, i) => (
                <div key={p} className="flex items-center gap-2 p-2 rounded border">
                  <span className="text-sm text-muted-foreground w-6">{i + 1}.</span>
                  <span className="flex-1 font-medium">{p}</span>
                  <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => movePriority(i, 'up')} disabled={i === 0}>
                    <ChevronUp className="h-4 w-4" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => movePriority(i, 'down')} disabled={i === priorities.length - 1}>
                    <ChevronDown className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => router.push('/app')}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving...</> : 'Save'}
          </Button>
        </div>
      </div>
    </AppShell>
  )
}
