'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Loader2, ArrowRight, ArrowLeft, Briefcase, AlertCircle, Copy, Plus, X } from 'lucide-react'

export function ApplyJobsStartForm() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [formData, setFormData] = useState({
    roles: [''],
    location: '',
    remote: true,
    salaryMin: '',
    salaryMax: '',
    recurrence: 'once' as 'once' | 'daily' | 'weekly' | 'monthly' | 'forever',
    alwaysKeepDone: false,
  })

  const addRole = () => {
    setFormData({ ...formData, roles: [...formData.roles, ''] })
  }

  const removeRole = (index: number) => {
    const newRoles = formData.roles.filter((_, i) => i !== index)
    setFormData({ ...formData, roles: newRoles.length > 0 ? newRoles : [''] })
  }

  const updateRole = (index: number, value: string) => {
    const newRoles = [...formData.roles]
    newRoles[index] = value
    setFormData({ ...formData, roles: newRoles })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const roles = formData.roles.filter(r => r.trim())
    if (roles.length === 0) {
      setError('Please add at least one job role')
      setLoading(false)
      return
    }

    try {
      const response = await fetch('/api/goals/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goalType: 'APPLY_JOBS',
          input: {
            roles,
            location: formData.location,
            remote: formData.remote,
            salaryRange: formData.salaryMin && formData.salaryMax ? {
              min: parseInt(formData.salaryMin),
              max: parseInt(formData.salaryMax),
            } : undefined,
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
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-emerald-50/30 to-teal-50/50 py-12 px-4">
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
            <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-600 flex items-center justify-center mb-2 shadow-lg">
              <Briefcase className="h-7 w-7 text-white" />
            </div>
            <CardTitle className="text-3xl font-bold text-slate-900">Apply Everywhere</CardTitle>
            <CardDescription className="text-base text-slate-600">
              Tell us what jobs you want and we'll apply automatically.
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
              <div className="space-y-3">
                <Label className="text-sm font-semibold text-slate-900">
                  Job Titles <span className="text-red-500">*</span>
                </Label>
                <div className="space-y-2">
                  {formData.roles.map((role, index) => (
                    <div key={index} className="flex gap-2">
                      <Input
                        value={role}
                        onChange={(e) => updateRole(index, e.target.value)}
                        placeholder="e.g., Software Engineer, Product Manager"
                        required={index === 0}
                        disabled={loading}
                        className="border-slate-200 focus:border-emerald-500 focus:ring-emerald-500"
                      />
                      {formData.roles.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => removeRole(index)}
                          disabled={loading}
                          className="text-slate-400 hover:text-red-600"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addRole}
                  disabled={loading}
                  className="border-slate-200 hover:bg-slate-50"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Add Another Role
                </Button>
                <p className="text-xs text-slate-500">Add multiple job titles to search for</p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="location" className="text-sm font-semibold text-slate-900">
                  Location <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="location"
                  value={formData.location}
                  onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                  placeholder="e.g., Remote, San Francisco, CA, New York"
                  required
                  disabled={loading}
                  className="border-slate-200 focus:border-emerald-500 focus:ring-emerald-500"
                />
                <p className="text-xs text-slate-500">Where do you want to work?</p>
              </div>

              <div className="flex items-center gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <input
                  type="checkbox"
                  id="remote"
                  checked={formData.remote}
                  onChange={(e) => setFormData({ ...formData, remote: e.target.checked })}
                  disabled={loading}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <Label htmlFor="remote" className="text-sm font-medium text-slate-900 cursor-pointer">
                  Remote only
                </Label>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="salaryMin" className="text-sm font-semibold text-slate-900">
                    Min Salary <span className="text-slate-400">(optional)</span>
                  </Label>
                  <Input
                    id="salaryMin"
                    type="number"
                    value={formData.salaryMin}
                    onChange={(e) => setFormData({ ...formData, salaryMin: e.target.value })}
                    placeholder="e.g., 100000"
                    disabled={loading}
                    className="border-slate-200 focus:border-emerald-500 focus:ring-emerald-500"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="salaryMax" className="text-sm font-semibold text-slate-900">
                    Max Salary <span className="text-slate-400">(optional)</span>
                  </Label>
                  <Input
                    id="salaryMax"
                    type="number"
                    value={formData.salaryMax}
                    onChange={(e) => setFormData({ ...formData, salaryMax: e.target.value })}
                    placeholder="e.g., 200000"
                    disabled={loading}
                    className="border-slate-200 focus:border-emerald-500 focus:ring-emerald-500"
                  />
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
                    className="w-full px-3 py-2 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 disabled:bg-slate-50 disabled:text-slate-500"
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
                      className="h-4 w-4 text-emerald-600 focus:ring-emerald-500 border-slate-300 rounded"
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
                  className="flex-1 bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 text-white font-semibold shadow-lg hover:shadow-xl transition-all"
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
