'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { BetaOnboardingFlow } from '@/components/onboarding/beta-onboarding-flow'

interface OnboardingForm {
  tone: string
  communicationStyle: string
  priorities: string[]
  workingHours: { start: string; end: string; timezone: string }
  boundaries: Record<string, any>
  rules: string[]
  riskTolerance: string
}

export default function OnboardingPage() {
  const router = useRouter()
  const supabase = createClient()
  const [loading, setLoading] = useState(false)
  const [step, setStep] = useState(1)
  const [user, setUser] = useState<any>(null)
  const [profile, setProfile] = useState<any>(null)

  // Check if user has completed identity profile
  useEffect(() => {
    const checkProfile = async () => {
      const { data: { user: authUser } } = await supabase.auth.getUser()
      if (!authUser) {
        router.push('/auth/login')
        return
      }

      setUser(authUser)

      const { data: userProfile } = await supabase
        .from('identity_profiles')
        .select('*')
        .eq('user_id', authUser.id)
        .single()

      setProfile(userProfile || null)

      // If profile exists but onboarding not completed, show beta flow
      // If no profile, show identity setup form
    }
    checkProfile()
  }, [router, supabase])
  const [formData, setFormData] = useState<Partial<OnboardingForm>>({
    tone: 'professional',
    communicationStyle: 'direct',
    priorities: [],
    workingHours: { start: '09:00', end: '17:00', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
    boundaries: {},
    rules: [],
    riskTolerance: 'medium',
  })

  const prioritiesList = [
    'Work deadlines',
    'University assignments',
    'Personal health',
    'Family time',
    'Skill development',
    'Networking',
    'Sleep',
    'Exercise',
  ]

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not authenticated')

      // Get priorities from checkboxes
      const selectedPriorities = prioritiesList.filter((p, i) => {
        const checkbox = document.getElementById(`priority-${i}`) as HTMLInputElement
        return checkbox?.checked
      })

      // Ensure user exists in public.users first (fixes foreign key constraint)
      const { error: userError } = await supabase
        .from('users')
        .upsert({
          id: user.id,
          email: user.email || '',
          full_name: user.user_metadata?.full_name || user.user_metadata?.name || null,
        }, {
          onConflict: 'id',
        })

      if (userError) {
        console.error('Error ensuring user exists:', userError)
        // Continue anyway - might already exist
      }

      const profile = {
        tone: formData.tone || 'professional',
        communication_style: formData.communicationStyle || 'direct',
        priorities: selectedPriorities,
        working_hours: formData.workingHours || { start: '09:00', end: '17:00', timezone: 'UTC' },
        boundaries: formData.boundaries || {},
        rules: formData.rules || [],
        risk_tolerance: formData.riskTolerance || 'medium',
        focus_blocks: [],
      }

      const { error } = await supabase
        .from('identity_profiles')
        .insert({
          user_id: user.id,
          ...profile,
        })

      if (error) throw error

      // Set default permissions
      await supabase.from('permissions').insert([
        { user_id: user.id, action_type: 'email_reply', permission_level: 'approval' },
        { user_id: user.id, action_type: 'calendar_accept', permission_level: 'approval' },
        { user_id: user.id, action_type: 'task_create', permission_level: 'auto' },
      ])

      // Create default free subscription
      await supabase.from('user_subscriptions').insert({
        user_id: user.id,
        plan_id: 'free',
        status: 'active',
      })

      // Redirect to beta onboarding flow
      router.push('/onboarding/beta')
    } catch (err: any) {
      alert(`Error: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  // Show beta onboarding flow if profile exists
  if (profile && user) {
    return <BetaOnboardingFlow user={user} profile={profile} />
  }

  // Show identity setup form if no profile
  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4">
      <div className="max-w-2xl mx-auto">
        <h1 className="text-3xl font-bold mb-8">Welcome to Digital Self OS</h1>
        <p className="text-gray-600 mb-8">
          Let's set up your digital identity. This will help your Digital Self make decisions on your behalf.
        </p>

        <form onSubmit={handleSubmit} className="space-y-8 bg-white p-8 rounded-lg shadow-md">
          {/* Step 1: Tone & Style */}
          <div>
            <h2 className="text-xl font-semibold mb-4">Communication Style</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Tone</label>
                <select
                  value={formData.tone || 'professional'}
                  onChange={(e) => setFormData({ ...formData, tone: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                >
                  <option value="professional">Professional</option>
                  <option value="casual">Casual</option>
                  <option value="friendly">Friendly</option>
                  <option value="formal">Formal</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Communication Style</label>
                <select
                  value={formData.communicationStyle || 'direct'}
                  onChange={(e) => setFormData({ ...formData, communicationStyle: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                >
                  <option value="direct">Direct</option>
                  <option value="concise">Concise</option>
                  <option value="detailed">Detailed</option>
                  <option value="empathetic">Empathetic</option>
                </select>
              </div>
            </div>
          </div>

          {/* Step 2: Priorities */}
          <div>
            <h2 className="text-xl font-semibold mb-4">What are your priorities?</h2>
            <p className="text-sm text-gray-600 mb-4">Select all that apply (used to prioritize tasks and decisions)</p>
            <div className="space-y-2">
              {prioritiesList.map((priority, i) => (
                <label key={i} className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id={`priority-${i}`}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>{priority}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Step 3: Working Hours */}
          <div>
            <h2 className="text-xl font-semibold mb-4">Working Hours</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Start Time</label>
                <input
                  type="time"
                  value={formData.workingHours?.start || '09:00'}
                  onChange={(e) => setFormData({
                    ...formData,
                    workingHours: { ...formData.workingHours!, start: e.target.value }
                  })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">End Time</label>
                <input
                  type="time"
                  value={formData.workingHours?.end || '17:00'}
                  onChange={(e) => setFormData({
                    ...formData,
                    workingHours: { ...formData.workingHours!, end: e.target.value }
                  })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                />
              </div>
            </div>
          </div>

          {/* Step 4: Risk Tolerance */}
          <div>
            <h2 className="text-xl font-semibold mb-4">Risk Tolerance</h2>
            <p className="text-sm text-gray-600 mb-4">How much should your Digital Self take action without approval?</p>
            <select
              value={formData.riskTolerance || 'medium'}
              onChange={(e) => setFormData({ ...formData, riskTolerance: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            >
              <option value="low">Low - Always ask first</option>
              <option value="medium">Medium - Ask for important decisions</option>
              <option value="high">High - Take action, explain later</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
          >
            {loading ? 'Saving...' : 'Complete Setup'}
          </button>
        </form>
      </div>
    </div>
  )
}
