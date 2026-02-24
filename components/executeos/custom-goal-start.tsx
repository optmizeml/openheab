'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Loader2, ArrowRight, ArrowLeft, Sparkles, AlertCircle, Copy } from 'lucide-react'

export function CustomGoalStartForm() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [formData, setFormData] = useState({
    intentText: '',
    speed: 'normal' as 'fast' | 'normal' | 'thorough',
    riskTolerance: 'medium' as 'low' | 'medium' | 'high',
    maxSteps: 10,
    recurrence: 'once' as 'once' | 'daily' | 'weekly' | 'monthly' | 'forever',
    alwaysKeepDone: false,
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    if (!formData.intentText.trim()) {
      setError('Please describe what you want me to do')
      setLoading(false)
      return
    }

    try {
      const response = await fetch('/api/goals/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goalType: 'CUSTOM_EXECUTION',
          input: {
            intentText: formData.intentText.trim(),
            speed: formData.speed,
            riskTolerance: formData.riskTolerance,
            maxSteps: formData.maxSteps,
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
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-indigo-50/30 to-purple-50/50 py-12 px-4">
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
            <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center mb-2 shadow-lg">
              <Sparkles className="h-7 w-7 text-white" />
            </div>
            <CardTitle className="text-3xl font-bold text-slate-900">Do This For Me</CardTitle>
            <CardDescription className="text-base text-slate-600">
              Describe what you want me to handle, and I'll break it down and execute it step by step.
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
                <Label htmlFor="intentText" className="text-sm font-semibold text-slate-900">
                  What do you want me to handle? <span className="text-red-500">*</span>
                </Label>
                <Textarea
                  id="intentText"
                  value={formData.intentText}
                  onChange={(e) => setFormData({ ...formData, intentText: e.target.value })}
                  placeholder="e.g., Launch a Shopify store and get my first 10 sales&#10;Manage my Instagram DMs forever&#10;Apply to every finance internship in London&#10;Find me ways to make money and execute them"
                  rows={8}
                  required
                  disabled={loading}
                  className="resize-none border-slate-200 focus:border-indigo-500 focus:ring-indigo-500"
                />
                <p className="text-xs text-slate-500">
                  Be as specific as possible. I'll break it down into steps and execute them.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="speed" className="text-sm font-semibold text-slate-900">
                    Speed
                  </Label>
                  <select
                    id="speed"
                    value={formData.speed}
                    onChange={(e) => setFormData({ ...formData, speed: e.target.value as any })}
                    className="flex h-11 w-full rounded-md border border-slate-200 bg-background px-3 py-2 text-sm focus:border-indigo-500 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={loading}
                  >
                    <option value="fast">Fast (prioritize speed)</option>
                    <option value="normal">Normal (balanced)</option>
                    <option value="thorough">Thorough (prioritize quality)</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="riskTolerance" className="text-sm font-semibold text-slate-900">
                    Risk Tolerance
                  </Label>
                  <select
                    id="riskTolerance"
                    value={formData.riskTolerance}
                    onChange={(e) => setFormData({ ...formData, riskTolerance: e.target.value as any })}
                    className="flex h-11 w-full rounded-md border border-slate-200 bg-background px-3 py-2 text-sm focus:border-indigo-500 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={loading}
                  >
                    <option value="low">Low (ask before acting)</option>
                    <option value="medium">Medium (act on safe steps)</option>
                    <option value="high">High (execute confidently)</option>
                  </select>
                </div>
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
                    className="w-full px-3 py-2 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 disabled:bg-slate-50 disabled:text-slate-500"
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
                      className="h-4 w-4 text-indigo-600 focus:ring-indigo-500 border-slate-300 rounded"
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
                  className="flex-1 bg-gradient-to-r from-indigo-600 to-purple-700 hover:from-indigo-700 hover:to-purple-800 text-white font-semibold shadow-lg hover:shadow-xl transition-all"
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
