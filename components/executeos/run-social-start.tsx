'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Loader2, ArrowRight, ArrowLeft, Share2, AlertCircle, Copy } from 'lucide-react'

export function RunSocialStartForm() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [formData, setFormData] = useState({
    platform: 'instagram' as 'instagram' | 'twitter' | 'linkedin' | 'all',
    niche: '',
    tone: 'professional' as 'professional' | 'casual' | 'friendly' | 'humorous',
    postingFrequency: 'daily' as 'daily' | 'twice-daily' | 'weekly',
    recurrence: 'once' as 'once' | 'daily' | 'weekly' | 'monthly' | 'forever',
    alwaysKeepDone: false,
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      const response = await fetch('/api/goals/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goalType: 'RUN_SOCIAL',
          input: {
            ...formData,
            recurrence: formData.alwaysKeepDone ? 'forever' : formData.recurrence,
          },
        }),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to start goal')
      }

      const result = await response.json()
      
      if (!result.goalId) {
        throw new Error('Goal creation failed: No goal ID returned')
      }
      
      router.push(`/goals/${result.goalId}`)
    } catch (err: any) {
      const errorMessage = err.message || 'Failed to start goal. Please try again.'
      setError(errorMessage)
      setLoading(false)
      console.error('Goal creation error:', err)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-purple-50/30 to-pink-50/50 py-12 px-4">
      <div className="max-w-2xl mx-auto">
        <Button
          variant="ghost"
          onClick={() => router.push('/')}
          className="mb-6 text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>

        <Card className="border-0 shadow-2xl bg-white/80 backdrop-blur-sm">
          <CardHeader className="space-y-3 pb-6">
            <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-purple-500 to-purple-600 flex items-center justify-center mb-2 shadow-lg">
              <Share2 className="h-7 w-7 text-white" />
            </div>
            <CardTitle className="text-3xl font-bold text-slate-900">Run My Social</CardTitle>
            <CardDescription className="text-base text-slate-600">
              Tell us about your brand and we'll generate and post content automatically.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {error && (
              <div className="mb-6 p-4 rounded-xl border border-red-200 bg-red-50/90 backdrop-blur-sm">
                <div className="flex items-start gap-3">
                  <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-red-800 mb-1">Error</p>
                    <p className="text-sm text-red-700 mb-3">{error}</p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs text-red-700 hover:text-red-900 hover:bg-red-100"
                      onClick={async () => {
                        await navigator.clipboard.writeText(error)
                        alert('Error details copied to clipboard')
                      }}
                    >
                      <Copy className="h-3 w-3 mr-1" />
                      Copy error details
                    </Button>
                  </div>
                </div>
              </div>
            )}
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="platform" className="text-sm font-semibold text-slate-900">
                  Platform <span className="text-red-500">*</span>
                </Label>
                <select
                  id="platform"
                  value={formData.platform}
                  onChange={(e) => setFormData({ ...formData, platform: e.target.value as any })}
                  className="flex h-11 w-full rounded-md border border-slate-200 bg-background px-3 py-2 text-sm focus:border-purple-500 focus:ring-purple-500 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={loading}
                  required
                >
                  <option value="instagram">Instagram</option>
                  <option value="twitter">Twitter</option>
                  <option value="linkedin">LinkedIn</option>
                  <option value="all">All Platforms</option>
                </select>
                <p className="text-xs text-slate-500">Which platform(s) do you want to post on?</p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="niche" className="text-sm font-semibold text-slate-900">
                  Niche/Topic <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="niche"
                  value={formData.niche}
                  onChange={(e) => setFormData({ ...formData, niche: e.target.value })}
                  placeholder="e.g., SaaS, fitness, entrepreneurship, tech"
                  required
                  disabled={loading}
                  className="border-slate-200 focus:border-purple-500 focus:ring-purple-500"
                />
                <p className="text-xs text-slate-500">What topics should we focus on?</p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="tone" className="text-sm font-semibold text-slate-900">
                  Tone <span className="text-red-500">*</span>
                </Label>
                <select
                  id="tone"
                  value={formData.tone}
                  onChange={(e) => setFormData({ ...formData, tone: e.target.value as any })}
                  className="flex h-11 w-full rounded-md border border-slate-200 bg-background px-3 py-2 text-sm focus:border-purple-500 focus:ring-purple-500 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={loading}
                  required
                >
                  <option value="professional">Professional</option>
                  <option value="casual">Casual</option>
                  <option value="friendly">Friendly</option>
                  <option value="humorous">Humorous</option>
                </select>
                <p className="text-xs text-slate-500">What tone should the content have?</p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="postingFrequency" className="text-sm font-semibold text-slate-900">
                  Posting Frequency <span className="text-red-500">*</span>
                </Label>
                <select
                  id="postingFrequency"
                  value={formData.postingFrequency}
                  onChange={(e) => setFormData({ ...formData, postingFrequency: e.target.value as any })}
                  className="flex h-11 w-full rounded-md border border-slate-200 bg-background px-3 py-2 text-sm focus:border-purple-500 focus:ring-purple-500 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={loading}
                  required
                >
                  <option value="daily">Daily</option>
                  <option value="twice-daily">Twice Daily</option>
                  <option value="weekly">Weekly</option>
                </select>
                <p className="text-xs text-slate-500">How often should we post?</p>
              </div>

              {/* Phase 4: Recurrence Selector */}
              <div className="space-y-3 pt-4 border-t border-slate-200">
                <Label className="text-sm font-semibold text-slate-900">
                  Schedule
                </Label>
                <div className="space-y-2">
                  <select
                    value={formData.recurrence}
                    onChange={(e) => setFormData({ ...formData, recurrence: e.target.value as any })}
                    disabled={loading || formData.alwaysKeepDone}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-purple-500 disabled:bg-slate-50 disabled:text-slate-500"
                  >
                    <option value="once">Run once</option>
                    <option value="daily">Run daily</option>
                    <option value="weekly">Run weekly</option>
                    <option value="monthly">Run monthly</option>
                    <option value="forever">Run continuously</option>
                  </select>
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="alwaysKeepDone"
                      checked={formData.alwaysKeepDone}
                      onChange={(e) => {
                        setFormData({
                          ...formData,
                          alwaysKeepDone: e.target.checked,
                          recurrence: e.target.checked ? 'forever' : formData.recurrence,
                        })
                      }}
                      disabled={loading}
                      className="h-4 w-4 text-purple-600 focus:ring-purple-500 border-slate-300 rounded"
                    />
                    <Label htmlFor="alwaysKeepDone" className="text-sm text-slate-700 cursor-pointer">
                      Always keep this done (runs continuously)
                    </Label>
                  </div>
                  {formData.recurrence !== 'once' && (
                    <p className="text-xs text-slate-500">
                      This goal will automatically run {formData.recurrence === 'daily' ? 'every day' : formData.recurrence === 'weekly' ? 'every week' : formData.recurrence === 'monthly' ? 'every month' : 'continuously'} until paused.
                    </p>
                  )}
                </div>
              </div>

              <div className="flex gap-3 pt-4 border-t border-slate-200">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => router.push('/')}
                  disabled={loading}
                  className="flex-1 border-slate-200 hover:bg-slate-50"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={loading}
                  className="flex-1 bg-gradient-to-r from-purple-600 to-purple-700 hover:from-purple-700 hover:to-purple-800 text-white font-semibold shadow-lg hover:shadow-xl transition-all"
                  size="lg"
                >
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      Starting...
                    </>
                  ) : (
                    <>
                      Start Goal
                      <ArrowRight className="ml-2 h-5 w-5" />
                    </>
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
