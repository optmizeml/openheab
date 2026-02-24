/**
 * POLICY BRAIN - Policy Manager UI
 * 
 * PHASE 7: Human-language policy statements
 */

'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Save, CheckCircle2 } from 'lucide-react'
import type { PolicyCategory, ActionRule } from '@/lib/policy/user-policy'

interface UserPolicy {
  category: PolicyCategory
  actionRule: ActionRule
  maxAmount?: number
  confidenceThreshold: string
  timeBufferDays: number
}

const CATEGORY_LABELS: Record<PolicyCategory, string> = {
  subscriptions: 'Subscriptions',
  refunds: 'Refunds',
  invoices: 'Invoices',
  payments: 'Payments',
  accounts: 'Account Changes',
  communication: 'Communication',
}

const ACTION_RULE_LABELS: Record<ActionRule, string> = {
  auto: 'Handle automatically',
  ask: 'Always ask',
  never: 'Never handle',
}

export function PolicyManager({ userId }: { userId: string }) {
  const [policies, setPolicies] = useState<UserPolicy[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    loadPolicies()
  }, [userId])

  async function loadPolicies() {
    try {
      const res = await fetch('/api/policy/policies')
      if (res.ok) {
        const data = await res.json()
        setPolicies(data.policies || [])
      }
    } catch (error) {
      console.error('Failed to load policies:', error)
    } finally {
      setLoading(false)
    }
  }

  async function savePolicy(category: PolicyCategory, updates: Partial<UserPolicy>) {
    setSaving(true)
    try {
      const res = await fetch('/api/policy/policies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          ...updates,
        }),
      })

      if (res.ok) {
        await loadPolicies()
      } else {
        const error = await res.json()
        alert(error.error || 'Failed to save policy')
      }
    } catch (error) {
      console.error('Failed to save policy:', error)
      alert('Failed to save policy')
    } finally {
      setSaving(false)
    }
  }

  function updatePolicy(category: PolicyCategory, updates: Partial<UserPolicy>) {
    setPolicies((prev) =>
      prev.map((p) => (p.category === category ? { ...p, ...updates } : p))
    )
  }

  function getPolicy(category: PolicyCategory): UserPolicy | undefined {
    return policies.find((p) => p.category === category)
  }

  if (loading) {
    return <Card><CardContent className="p-4">Loading policies...</CardContent></Card>
  }

  const categories: PolicyCategory[] = ['subscriptions', 'refunds', 'invoices', 'payments', 'accounts', 'communication']

  return (
    <Card>
      <CardHeader>
        <CardTitle>How I Want Things Handled</CardTitle>
        <p className="text-sm text-slate-500">
          Set your preferences once. ExecutionOS will make consistent decisions forever.
        </p>
      </CardHeader>
      <CardContent className="space-y-6">
        {categories.map((category) => {
          const policy = getPolicy(category)
          if (!policy) return null

          return (
            <div key={category} className="border rounded-lg p-4 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-medium text-slate-900">{CATEGORY_LABELS[category]}</h3>
                  <p className="text-sm text-slate-500">
                    {policy.actionRule === 'auto' && 'Handle automatically'}
                    {policy.actionRule === 'ask' && 'Always ask before handling'}
                    {policy.actionRule === 'never' && 'Never handle'}
                  </p>
                </div>
                <Badge variant="outline">{ACTION_RULE_LABELS[policy.actionRule]}</Badge>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label htmlFor={`${category}-auto`}>Handle automatically</Label>
                  <Switch
                    id={`${category}-auto`}
                    checked={policy.actionRule === 'auto'}
                    onCheckedChange={(checked: boolean) => {
                      updatePolicy(category, { actionRule: checked ? 'auto' : 'ask' })
                      savePolicy(category, { actionRule: checked ? 'auto' : 'ask' })
                    }}
                  />
                </div>

                {policy.actionRule === 'auto' && (
                  <div className="space-y-2 pl-6">
                    <Label htmlFor={`${category}-amount`}>Maximum amount (auto-execute up to)</Label>
                    <Input
                      id={`${category}-amount`}
                      type="number"
                      placeholder="No limit"
                      value={policy.maxAmount || ''}
                      onChange={(e) => {
                        const value = e.target.value ? parseFloat(e.target.value) : undefined
                        updatePolicy(category, { maxAmount: value })
                      }}
                      onBlur={() => savePolicy(category, { maxAmount: policy.maxAmount })}
                    />
                  </div>
                )}

                {policy.actionRule === 'never' && (
                  <div className="flex items-center gap-2 text-sm text-slate-500">
                    <CheckCircle2 className="h-4 w-4" />
                    ExecutionOS will never handle {CATEGORY_LABELS[category].toLowerCase()}
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </CardContent>
    </Card>
  )
}
