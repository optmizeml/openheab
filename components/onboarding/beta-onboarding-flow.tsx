'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { 
  CheckCircle2, 
  Mail, 
  MessageSquare, 
  Rocket, 
  ArrowRight, 
  Loader2,
  Sparkles,
  Shield,
  Zap,
} from 'lucide-react'
import type { User } from '@supabase/supabase-js'

interface BetaOnboardingFlowProps {
  user: User
  profile: {
    user_id: string
    onboarding_completed_at?: string | null
    first_win_completed?: boolean | null
    tone?: string
    risk_tolerance?: string
    priorities?: string[]
  }
}

export function BetaOnboardingFlow({ user, profile }: BetaOnboardingFlowProps) {
  const router = useRouter()
  const supabase = createClient()
  const [step, setStep] = useState(1)
  const [loading, setLoading] = useState(false)
  const [connections, setConnections] = useState<{ google: boolean; slack: boolean }>({
    google: false,
    slack: false,
  })
  const [tone, setTone] = useState(profile.tone || 'professional')
  const [riskTolerance, setRiskTolerance] = useState(profile.risk_tolerance || 'medium')

  // Check connections on mount
  useEffect(() => {
    const checkConnections = async () => {
      const { data } = await supabase
        .from('oauth_connections')
        .select('provider')
        .eq('user_id', user.id)

      setConnections({
        google: data?.some((c: any) => c.provider === 'google') || false,
        slack: data?.some((c: any) => c.provider === 'slack') || false,
      })
    }
    checkConnections()
  }, [user.id, supabase])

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

  const handleSaveTraining = async () => {
    setLoading(true)
    try {
      await supabase
        .from('identity_profiles')
        .update({
          tone,
          risk_tolerance: riskTolerance,
        })
        .eq('user_id', user.id)
      
      setStep(2)
    } catch (err: any) {
      alert(`Error: ${err.message || err}`)
    } finally {
      setLoading(false)
    }
  }

  const handleSkipSlack = () => {
    setStep(4)
  }

  const handleRunFirstOrchestrator = async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/orchestrator/run', { method: 'POST' })
      if (!response.ok) throw new Error('Failed to run orchestrator')
      
      const result = await response.json()
      
      // Mark onboarding complete and move to first win
      await supabase
        .from('identity_profiles')
        .update({
          onboarding_completed_at: new Date().toISOString(),
          onboarding_checklist: {
            connect_google: connections.google,
            connect_slack: connections.slack,
            run_first_sync: true,
          },
        })
        .eq('user_id', user.id)

      // Redirect to first win screen
      router.push('/onboarding/first-win')
    } catch (err: any) {
      alert(`Error: ${err.message || err}`)
    } finally {
      setLoading(false)
    }
  }

  // If already completed onboarding, don't show this flow
  if (profile.onboarding_completed_at) {
    return null
  }

  // Zero-config: Skip to execution if user wants to start immediately
  // Only show training step, then allow immediate execution
  const totalSteps = 3 // Removed mandatory Google connection step

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-background to-muted/30 p-4">
      <Card className="w-full max-w-2xl shadow-xl border-0">
        <CardHeader className="text-center pb-8">
          <div className="flex justify-center mb-4">
            <div className="rounded-full bg-primary/10 p-4">
              <Sparkles className="h-8 w-8 text-primary" />
            </div>
          </div>
          <CardTitle className="text-3xl font-light mb-2">Let's train your assistant</CardTitle>
          <CardDescription className="text-base">
            A few quick questions so I can work the way you prefer
          </CardDescription>
          <div className="mt-6">
          <div className="w-full bg-muted rounded-full h-1.5">
            <div
              className="bg-primary h-1.5 rounded-full transition-all duration-500"
              style={{ width: `${(step / totalSteps) * 100}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground mt-2">Step {step} of {totalSteps}</p>
          {step === 1 && (
            <p className="text-xs text-muted-foreground mt-1">You can skip this and start immediately if you prefer</p>
          )}
          </div>
        </CardHeader>
        <CardContent className="space-y-8 pb-8">
          {/* Step 1: Train Assistant */}
          {step === 1 && (
            <div className="space-y-6">
              <div className="space-y-4">
                <div>
                  <Label className="text-base font-medium mb-3 block">How should I communicate?</Label>
                  <p className="text-sm text-muted-foreground mb-4">
                    Choose the tone I'll use when handling your emails and messages
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    {['professional', 'friendly', 'casual', 'formal'].map((t) => (
                      <Button
                        key={t}
                        variant={tone === t ? 'default' : 'outline'}
                        onClick={() => setTone(t)}
                        className="capitalize"
                      >
                        {t}
                      </Button>
                    ))}
                  </div>
                </div>

                <Separator />

                <div>
                  <Label className="text-base font-medium mb-3 block">How much should I handle automatically?</Label>
                  <p className="text-sm text-muted-foreground mb-4">
                    I'll always ask before anything important, but this sets my default approach
                  </p>
                  <div className="space-y-2">
                    {[
                      { value: 'low', label: 'Ask me first', desc: 'I prefer to approve most actions' },
                      { value: 'medium', label: 'Use your judgment', desc: 'Handle safe things, ask about important decisions' },
                      { value: 'high', label: 'Run', desc: 'Take action and explain what I did' },
                    ].map((option) => (
                      <Button
                        key={option.value}
                        variant={riskTolerance === option.value ? 'default' : 'outline'}
                        onClick={() => setRiskTolerance(option.value)}
                        className="w-full justify-start h-auto py-3 px-4"
                      >
                        <div className="text-left flex-1">
                          <div className="font-medium">{option.label}</div>
                          <div className="text-xs opacity-80 mt-0.5">{option.desc}</div>
                        </div>
                      </Button>
                    ))}
                  </div>
                </div>
              </div>

              <Button
                onClick={handleSaveTraining}
                disabled={loading}
                size="lg"
                className="w-full"
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    Continue
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </>
                )}
              </Button>
            </div>
          )}

          {/* Step 2: Connect Slack (Optional) - Deferred */}
          {step === 2 && (
            <div className="text-center space-y-6">
              <div className="w-20 h-20 rounded-full bg-purple-100 flex items-center justify-center mx-auto">
                <MessageSquare className="h-10 w-10 text-purple-600" />
              </div>
              <div>
                <h3 className="text-2xl font-light mb-3">Connect Slack (optional)</h3>
                <p className="text-muted-foreground text-base">
                  I can handle your work messages too, if you'd like
                </p>
                <Badge variant="outline" className="mt-3">Optional</Badge>
              </div>
              
              {connections.slack ? (
                <div className="rounded-lg border-2 border-green-200 bg-green-50/50 p-6">
                  <div className="flex items-center justify-center gap-3 text-green-700">
                    <CheckCircle2 className="h-6 w-6" />
                    <span className="font-medium text-lg">Connected</span>
                  </div>
                </div>
              ) : (
                <Button
                  onClick={handleConnectSlack}
                  size="lg"
                  variant="outline"
                  className="w-full h-12 text-base"
                >
                  <MessageSquare className="mr-2 h-5 w-5" />
                  Connect Slack
                </Button>
              )}

              <div className="flex gap-3">
                <Button
                  onClick={handleSkipSlack}
                  variant="ghost"
                  className="flex-1"
                  size="lg"
                >
                  Skip
                </Button>
                <Button
                  onClick={() => setStep(3)}
                  className="flex-1"
                  size="lg"
                >
                  Continue
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </div>
          )}

          {/* Step 3: Run First Execution */}
          {step === 3 && (
            <div className="text-center space-y-6">
              <div className="w-20 h-20 rounded-full bg-green-100 flex items-center justify-center mx-auto">
                <Rocket className="h-10 w-10 text-green-600" />
              </div>
              <div>
                <h3 className="text-2xl font-light mb-3">Let me handle your day</h3>
                <p className="text-muted-foreground text-base max-w-md mx-auto">
                  I'll scan your emails and calendar, handle safe actions automatically, and show you exactly what I did
                </p>
              </div>
              
              <Button
                onClick={handleRunFirstOrchestrator}
                disabled={loading}
                size="lg"
                className="w-full h-14 text-base"
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    Handling your day...
                  </>
                ) : (
                  <>
                    <Rocket className="mr-2 h-5 w-5" />
                    Run My Day
                  </>
                )}
              </Button>

              <p className="text-sm text-muted-foreground">
                This usually takes about a minute. I'll show you results when I'm done.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
