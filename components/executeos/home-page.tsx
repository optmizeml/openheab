'use client'

import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Users, Briefcase, Share2, AlertCircle, CheckCircle2, X, Sparkles, ArrowRight, Zap } from 'lucide-react'
import { UniversalTaskInput } from './universal-task-input'
import { GlobalKillSwitch } from './global-kill-switch'

interface HomePageContentProps {
  activeGoalsCount: number
  error?: string
  connected?: string
  canAccessCustomGoals?: boolean
}

export function HomePageContent({ activeGoalsCount, error: initialError, connected: initialConnected, canAccessCustomGoals = false }: HomePageContentProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [error, setError] = useState<string | null>(initialError || null)
  const [connected, setConnected] = useState<string | null>(initialConnected || null)
  const [isMounted, setIsMounted] = useState(false)

  // Ensure component is mounted on client (fixes hydration issues)
  useEffect(() => {
    setIsMounted(true)
  }, [])

  // Clear messages after 5 seconds
  useEffect(() => {
    if (error || connected) {
      const timer = setTimeout(() => {
        setError(null)
        setConnected(null)
        router.replace('/')
      }, 5000)
      return () => clearTimeout(timer)
    }
  }, [error, connected, router])

  const getErrorMessage = (errorCode: string) => {
    const messages: Record<string, string> = {
      'auth_failed': 'Authentication failed. Please try again.',
      'unauthorized': 'Unauthorized. Please sign in.',
      'no_token': 'Failed to get access token. Please try connecting again.',
      'slack_auth_failed': 'Slack connection failed. Please try again.',
      'OAuth failed': 'OAuth connection failed. Please try again.',
    }
    return messages[errorCode] || `Error: ${decodeURIComponent(errorCode)}`
  }

  // Don't render until mounted (prevents hydration mismatch)
  if (!isMounted) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto mb-4"></div>
          <p className="text-slate-600">Loading...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50">
      {/* Hero Section */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-grid-slate-100 [mask-image:linear-gradient(0deg,white,rgba(255,255,255,0.6))] -z-10" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-16">
          {/* Error/Success Messages */}
          {(error || connected) && (
            <div className={`mb-8 max-w-md mx-auto p-4 rounded-xl border backdrop-blur-sm ${
              error ? 'bg-red-50/90 border-red-200 shadow-lg' : 'bg-green-50/90 border-green-200 shadow-lg'
            }`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {error ? (
                    <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0" />
                  ) : (
                    <CheckCircle2 className="h-5 w-5 text-green-600 flex-shrink-0" />
                  )}
                  <p className={`text-sm font-medium ${error ? 'text-red-800' : 'text-green-800'}`}>
                    {error ? getErrorMessage(error) : `${connected === 'google' ? 'Google' : 'Slack'} connected successfully!`}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0"
                  onClick={() => {
                    setError(null)
                    setConnected(null)
                    router.replace('/')
                  }}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}

          <div className="text-center space-y-6 mb-16">
            <div className="flex items-center justify-center gap-4 mb-4">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-blue-100/80 text-blue-700 text-sm font-medium">
                <Sparkles className="h-4 w-4" />
                <span>ExecuteOS</span>
              </div>
              <a
                href="/?pricing=true"
                className="text-sm text-slate-600 hover:text-slate-900 underline"
              >
                Pricing
              </a>
            </div>
            <h1 className="text-6xl md:text-7xl font-bold tracking-tight bg-gradient-to-br from-slate-900 via-slate-800 to-slate-600 bg-clip-text text-transparent">
              What do you want me to handle?
            </h1>
            <p className="text-xl md:text-2xl text-slate-600 max-w-2xl mx-auto font-light">
              Tell me anything. I'll break it down and execute it step by step.
            </p>
            
            {/* Universal Task Input - Prominent */}
            <div className="max-w-3xl mx-auto mt-8">
              <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-xl border-2 border-indigo-200 p-6">
                <UniversalTaskInput />
              </div>
            </div>
            
            <div className="pt-6">
              <p className="text-sm text-slate-500">Or choose a quick start:</p>
            </div>
            {activeGoalsCount > 0 && (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-slate-100 text-slate-700 text-sm">
                <Zap className="h-4 w-4" />
                <span>{activeGoalsCount} active goal{activeGoalsCount !== 1 ? 's' : ''} running</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Goal Cards */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-20">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Get Me Clients */}
          <Card className="group relative overflow-hidden border-0 shadow-xl hover:shadow-2xl transition-all duration-300 bg-gradient-to-br from-white to-blue-50/50 hover:scale-[1.02]">
            <div className="absolute inset-0 bg-gradient-to-br from-blue-500/0 to-blue-500/0 group-hover:from-blue-500/5 group-hover:to-indigo-500/5 transition-all duration-300" />
            <CardHeader className="relative pb-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center mb-6 shadow-lg group-hover:shadow-xl transition-shadow">
                <Users className="h-8 w-8 text-white" />
              </div>
              <CardTitle className="text-2xl font-bold text-slate-900 mb-2">Get Me Clients</CardTitle>
              <CardDescription className="text-slate-600 text-base">
                Automatically find and reach out to potential clients. Send personalized emails, track replies, and book calls.
              </CardDescription>
            </CardHeader>
            <CardContent className="relative pt-0">
              <Button
                onClick={() => router.push('/goal/get-clients/start')}
                size="lg"
                className="w-full h-12 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-semibold shadow-lg hover:shadow-xl transition-all group/btn"
              >
                Start
                <ArrowRight className="ml-2 h-5 w-5 group-hover/btn:translate-x-1 transition-transform" />
              </Button>
            </CardContent>
          </Card>

          {/* Apply Everywhere For Me */}
          <Card className="group relative overflow-hidden border-0 shadow-xl hover:shadow-2xl transition-all duration-300 bg-gradient-to-br from-white to-emerald-50/50 hover:scale-[1.02]">
            <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/0 to-emerald-500/0 group-hover:from-emerald-500/5 group-hover:to-teal-500/5 transition-all duration-300" />
            <CardHeader className="relative pb-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-600 flex items-center justify-center mb-6 shadow-lg group-hover:shadow-xl transition-shadow">
                <Briefcase className="h-8 w-8 text-white" />
              </div>
              <CardTitle className="text-2xl font-bold text-slate-900 mb-2">Apply Everywhere</CardTitle>
              <CardDescription className="text-slate-600 text-base">
                Search and apply to jobs automatically. Customize applications, track submissions, and land interviews.
              </CardDescription>
            </CardHeader>
            <CardContent className="relative pt-0">
              <Button
                onClick={() => router.push('/goal/apply-jobs/start')}
                size="lg"
                className="w-full h-12 bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 text-white font-semibold shadow-lg hover:shadow-xl transition-all group/btn"
              >
                Start
                <ArrowRight className="ml-2 h-5 w-5 group-hover/btn:translate-x-1 transition-transform" />
              </Button>
            </CardContent>
          </Card>

          {/* Run My Social Media */}
          <Card className="group relative overflow-hidden border-0 shadow-xl hover:shadow-2xl transition-all duration-300 bg-gradient-to-br from-white to-purple-50/50 hover:scale-[1.02]">
            <div className="absolute inset-0 bg-gradient-to-br from-purple-500/0 to-purple-500/0 group-hover:from-purple-500/5 group-hover:to-pink-500/5 transition-all duration-300" />
            <CardHeader className="relative pb-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-500 to-purple-600 flex items-center justify-center mb-6 shadow-lg group-hover:shadow-xl transition-shadow">
                <Share2 className="h-8 w-8 text-white" />
              </div>
              <CardTitle className="text-2xl font-bold text-slate-900 mb-2">Run My Social</CardTitle>
              <CardDescription className="text-slate-600 text-base">
                Generate and post content automatically. Create engaging posts, schedule updates, and grow your audience.
              </CardDescription>
            </CardHeader>
            <CardContent className="relative pt-0">
              <Button
                onClick={() => router.push('/goal/run-social/start')}
                size="lg"
                className="w-full h-12 bg-gradient-to-r from-purple-600 to-purple-700 hover:from-purple-700 hover:to-purple-800 text-white font-semibold shadow-lg hover:shadow-xl transition-all group/btn"
              >
                Start
                <ArrowRight className="ml-2 h-5 w-5 group-hover/btn:translate-x-1 transition-transform" />
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* Custom Goal Button (Gated) */}
        {canAccessCustomGoals && (
          <div className="mt-12">
            <Card className="border-2 border-indigo-200 bg-gradient-to-br from-indigo-50 to-purple-50/50 shadow-xl">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between gap-6">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg">
                      <Sparkles className="h-6 w-6 text-white" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-slate-900">Do This For Me</h3>
                      <p className="text-sm text-slate-600">
                        Describe anything you want handled, and I'll break it down and execute it.
                      </p>
                    </div>
                  </div>
                  <Button
                    onClick={() => router.push('/goal/custom/start')}
                    size="lg"
                    className="bg-gradient-to-r from-indigo-600 to-purple-700 hover:from-indigo-700 hover:to-purple-800 text-white font-semibold shadow-lg hover:shadow-xl transition-all whitespace-nowrap"
                  >
                    Start Custom Goal
                    <ArrowRight className="ml-2 h-5 w-5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {activeGoalsCount > 0 && (
          <div className="text-center mt-8">
            <Button
              variant="outline"
              size="lg"
              onClick={() => router.push('/goals')}
              className="border-2 border-slate-200 hover:border-slate-300 bg-white/80 backdrop-blur-sm"
            >
              View All Active Goals
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
