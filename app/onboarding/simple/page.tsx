/**
 * Viral-Grade Onboarding
 *
 * Step 1 → choose starter goal OR type custom goal.
 * Starter goals above input; one click runs the agent.
 * First run never requires connectors (starters are content/research/planning only).
 */

'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { Sparkles, MessageSquare, FileText, Calendar, Zap, Search, Target } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { getStarterGoals, type StarterGoal } from '@/lib/executeos/starter-goals'

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  productivity: <Zap className="h-4 w-4" />,
  research: <Search className="h-4 w-4" />,
  communication_draft: <MessageSquare className="h-4 w-4" />,
  planning: <Calendar className="h-4 w-4" />,
  personal_organization: <Target className="h-4 w-4" />,
}

const starterGoals = getStarterGoals()

export default function SimpleOnboardingPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const supabase = createClient()
  const [task, setTask] = useState('')
  const [loading, setLoading] = useState(false)
  const [selectedStarterId, setSelectedStarterId] = useState<string | null>(null)

  useEffect(() => {
    const refCode = searchParams.get('ref')
    if (refCode) sessionStorage.setItem('referral_code', refCode)
  }, [searchParams])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!task.trim() || loading) return

    setLoading(true)

    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        router.push('/auth/login')
        return
      }

      // Identity gate: custom goal (not a starter) requires at least one identity
      if (!selectedStarterId) {
        const res = await fetch('/api/user/has-identity')
        const data = await res.json().catch(() => ({}))
        if (data.hasIdentity === false) {
          router.push('/connect?from=onboarding')
          setLoading(false)
          return
        }
      }

      // Ensure user exists in public.users
      await supabase
        .from('users')
        .upsert({
          id: user.id,
          email: user.email || '',
          full_name: user.user_metadata?.full_name || user.user_metadata?.name || null,
        }, {
          onConflict: 'id',
        })

      // Create minimal identity profile (can be filled later)
      const { error: profileError } = await supabase
        .from('identity_profiles')
        .upsert({
          user_id: user.id,
          tone: 'professional',
          communication_style: 'direct',
          priorities: [],
          working_hours: { start: '09:00', end: '17:00', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
          boundaries: {},
          rules: [],
          risk_tolerance: 'medium',
          focus_blocks: [],
        }, {
          onConflict: 'user_id',
        })

      if (profileError) {
        console.warn('Profile creation error:', profileError)
        // Continue anyway
      }

      // Set default permissions
      await supabase.from('permissions').upsert([
        { user_id: user.id, action_type: 'email_reply', permission_level: 'approval' },
        { user_id: user.id, action_type: 'calendar_accept', permission_level: 'approval' },
        { user_id: user.id, action_type: 'task_create', permission_level: 'auto' },
      ], {
        onConflict: 'user_id,action_type',
      })

      // Create default free subscription
      await supabase.from('user_subscriptions').upsert({
        user_id: user.id,
        plan_id: 'free',
        status: 'active',
      }, {
        onConflict: 'user_id',
      })

      // Handle referral code if present
      const refCode = sessionStorage.getItem('referral_code')
      if (refCode) {
        try {
          const response = await fetch('/api/referrals/use', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ referralCode: refCode }),
          })
          if (response.ok) {
            sessionStorage.removeItem('referral_code')
          }
        } catch (error) {
          console.warn('Failed to use referral code:', error)
          // Don't fail onboarding if referral fails
        }
      }

      // Create goal with the first task
      const { data: goal, error: goalError } = await supabase
        .from('goals')
        .insert({
          user_id: user.id,
          type: 'CUSTOM_EXECUTION',
          intent_text: task.trim(),
          status: 'pending',
          input_json: {
            intentText: task.trim(),
            speed: 'normal',
            riskTolerance: 'normal',
            maxSteps: 15,
          },
        })
        .select()
        .single()

      if (goalError) throw goalError

      // Start execution
      const response = await fetch('/api/goals/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goalType: 'CUSTOM_EXECUTION',
          input: {
            intentText: task.trim(),
            speed: 'normal',
            riskTolerance: 'normal',
            maxSteps: 15,
          },
        }),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.message || 'Failed to start')
      }

      // Redirect to app with first task
      router.push(`/app?firstTask=true`)
    } catch (err: any) {
      console.error('Onboarding error:', err)
      alert(`Something went wrong: ${err.message || 'Please try again'}`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50 flex items-center justify-center px-4">
      <div className="max-w-2xl w-full">
        <div className="text-center mb-6">
          <div className="flex items-center justify-center gap-2 mb-4">
            <Sparkles className="h-8 w-8 text-indigo-600" />
            <span className="text-3xl font-bold text-slate-900">ExecuteOS</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-bold text-slate-900 mb-2">
            Give me something you don't want to think about anymore.
          </h1>
          <p className="text-slate-600 mb-2">Step 1 — choose a starter goal or type your own:</p>
          <p className="text-xs text-slate-500">Connectors are optional until a task needs them.</p>
        </div>

        {/* Starter goals above input — one click runs */}
        <div className="mb-6 max-h-[320px] overflow-y-auto rounded-lg border-2 border-slate-200 bg-white p-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {starterGoals.map((goal) => (
              <button
                key={goal.id}
                type="button"
                onClick={() => {
                  setTask(goal.prompt)
                  setSelectedStarterId(goal.id)
                  setTimeout(() => {
                    const form = document.querySelector('form')
                    if (form) form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }))
                  }, 80)
                }}
                disabled={loading}
                className={`
                  text-left p-3 rounded-lg border-2 transition-all
                  ${selectedStarterId === goal.id ? 'border-indigo-500 bg-indigo-50 shadow-sm' : 'border-slate-100 hover:border-indigo-200 hover:bg-slate-50'}
                  ${loading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
                `}
              >
                <div className="flex items-start gap-2">
                  <div className={`mt-0.5 shrink-0 ${selectedStarterId === goal.id ? 'text-indigo-600' : 'text-slate-400'}`}>
                    {CATEGORY_ICONS[goal.category] ?? <FileText className="h-4 w-4" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="font-medium text-slate-900 text-sm">{goal.title}</span>
                      <Badge variant="outline" className="text-xs bg-slate-50 text-slate-500 border-slate-200">
                        {goal.category.replace('_', ' ')}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-500 line-clamp-2">{goal.description}</p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Textarea
            value={task}
            onChange={(e) => {
              setTask(e.target.value)
              setSelectedStarterId(null)
            }}
            placeholder="Or type a custom goal..."
            className="min-h-[100px] text-base border-2 border-slate-300 focus:border-indigo-500 rounded-lg p-4"
            disabled={loading}
          />
          <Button
            type="submit"
            disabled={!task.trim() || loading}
            size="lg"
            className="w-full bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-semibold py-6 text-lg"
          >
            {loading ? 'Starting...' : 'Start'}
          </Button>
        </form>
      </div>
    </div>
  )
}
