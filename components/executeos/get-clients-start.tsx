'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Loader2, ArrowRight, AlertCircle, Copy, ArrowLeft, Mail, Upload, FileText } from 'lucide-react'

export function GetClientsStartForm() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [formData, setFormData] = useState({
    offer: '',
    idealCustomer: '',
    calendlyLink: '',
    leadsText: '',
    leadsCSV: null as File | null,
    channel: 'email' as 'email' | 'instagram' | 'linkedin' | 'all',
    recurrence: 'once' as 'once' | 'daily' | 'weekly' | 'monthly' | 'forever',
    alwaysKeepDone: false,
    // Legacy fields for backward compatibility
    niche: '',
    targetCustomer: '',
    preferredChannel: 'email' as 'email' | 'instagram' | 'linkedin' | 'all',
  })
  const [importMethod, setImportMethod] = useState<'paste' | 'csv' | 'auto'>('paste')
  const [csvPreview, setCsvPreview] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      // Handle CSV file if uploaded
      let leadsText = formData.leadsText
      if (importMethod === 'csv' && formData.leadsCSV) {
        leadsText = await formData.leadsCSV.text()
      }

      // Normalize input (use new format, fallback to legacy)
      const input = {
        offer: formData.offer,
        idealCustomer: formData.idealCustomer || formData.targetCustomer,
        calendlyLink: formData.calendlyLink,
        leadsText: importMethod === 'auto' ? undefined : leadsText,
        leadsCSV: importMethod === 'csv' ? true : false,
        importMethod: importMethod,
        channel: formData.channel || formData.preferredChannel || 'email',
        recurrence: formData.alwaysKeepDone ? 'forever' : formData.recurrence,
        // Legacy fields for backward compatibility
        niche: formData.niche,
        targetCustomer: formData.targetCustomer,
        preferredChannel: formData.preferredChannel,
      }

      const response = await fetch('/api/goals/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goalType: 'GET_CLIENTS',
          input,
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
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50 py-12 px-4">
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
            <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center mb-2 shadow-lg">
              <Mail className="h-7 w-7 text-white" />
            </div>
            <CardTitle className="text-3xl font-bold text-slate-900">Get Me Clients</CardTitle>
            <CardDescription className="text-base text-slate-600">
              Tell us about your business and we'll start reaching out to potential clients automatically.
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
                <Label htmlFor="offer" className="text-sm font-semibold text-slate-900">
                  What do you offer? <span className="text-red-500">*</span>
                </Label>
              <Textarea
                id="offer"
                value={formData.offer}
                onChange={(e) => setFormData({ ...formData, offer: e.target.value })}
                  placeholder="e.g., Automated email marketing that saves 10 hours/week for small businesses"
                  rows={4}
                required
                disabled={loading}
                  className="resize-none border-slate-200 focus:border-blue-500 focus:ring-blue-500"
              />
                <p className="text-xs text-slate-500">Be specific about the value you provide</p>
            </div>

            <div className="space-y-2">
                <Label htmlFor="idealCustomer" className="text-sm font-semibold text-slate-900">
                  Who's your ideal customer? <span className="text-red-500">*</span>
                </Label>
              <Input
                  id="idealCustomer"
                  value={formData.idealCustomer}
                  onChange={(e) => setFormData({ ...formData, idealCustomer: e.target.value })}
                  placeholder="e.g., Small business owners with 5-50 employees in the tech industry"
                required
                disabled={loading}
                  className="border-slate-200 focus:border-blue-500 focus:ring-blue-500"
                />
                <p className="text-xs text-slate-500">Describe your target audience</p>
              </div>

              <div className="space-y-3">
                <Label className="text-sm font-semibold text-slate-900">
                  Leads <span className="text-red-500">*</span>
                </Label>
                
                {/* Import Method Selector */}
                <div className="flex gap-2 mb-3">
                  <Button
                    type="button"
                    variant={importMethod === 'paste' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setImportMethod('paste')}
                    className="flex-1"
                  >
                    <FileText className="h-4 w-4 mr-2" />
                    Paste
                  </Button>
                  <Button
                    type="button"
                    variant={importMethod === 'csv' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setImportMethod('csv')}
                    className="flex-1"
                  >
                    <Upload className="h-4 w-4 mr-2" />
                    Upload CSV
                  </Button>
                  <Button
                    type="button"
                    variant={importMethod === 'auto' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setImportMethod('auto')}
                    className="flex-1"
                  >
                    <Mail className="h-4 w-4 mr-2" />
                    Auto Source
                  </Button>
            </div>

                {/* Paste Method */}
                {importMethod === 'paste' && (
                  <div className="space-y-2">
                    <Textarea
                      id="leadsText"
                      value={formData.leadsText}
                      onChange={(e) => setFormData({ ...formData, leadsText: e.target.value })}
                      placeholder="john@example.com,John Doe,Acme Corp&#10;jane@example.com,Jane Smith,XYZ Inc&#10;bob@example.com"
                      rows={8}
                      required={importMethod === 'paste'}
                      disabled={loading}
                      className="resize-none border-slate-200 focus:border-blue-500 focus:ring-blue-500 font-mono text-sm"
                    />
                    <p className="text-xs text-slate-500">
                      One per line. Format: email or email,name,company
                    </p>
                  </div>
                )}

                {/* CSV Upload Method */}
                {importMethod === 'csv' && (
            <div className="space-y-2">
                    <div className="border-2 border-dashed border-slate-300 rounded-lg p-6 text-center">
                      <input
                        type="file"
                        id="csvFile"
                        accept=".csv"
                        onChange={async (e) => {
                          const file = e.target.files?.[0]
                          if (file) {
                            setFormData({ ...formData, leadsCSV: file })
                            const text = await file.text()
                            setCsvPreview(text.substring(0, 500))
                          }
                        }}
                disabled={loading}
                        className="hidden"
                      />
                      <label
                        htmlFor="csvFile"
                        className="cursor-pointer flex flex-col items-center gap-2"
                      >
                        <Upload className="h-8 w-8 text-slate-400" />
                        <span className="text-sm font-medium text-slate-700">
                          {formData.leadsCSV ? formData.leadsCSV.name : 'Click to upload CSV'}
                        </span>
                        <span className="text-xs text-slate-500">
                          CSV with columns: email, name, company (optional)
                        </span>
                      </label>
                    </div>
                    {csvPreview && (
                      <div className="p-3 bg-slate-50 rounded border border-slate-200">
                        <p className="text-xs font-medium text-slate-700 mb-1">Preview:</p>
                        <pre className="text-xs text-slate-600 font-mono whitespace-pre-wrap">
                          {csvPreview}...
                        </pre>
                      </div>
                    )}
                  </div>
                )}

                {/* Auto Source Method */}
                {importMethod === 'auto' && (
                  <div className="space-y-3 p-4 bg-blue-50 rounded-lg border border-blue-200">
                    <p className="text-sm text-blue-900">
                      ExecuteOS will automatically discover leads from public business sources.
                    </p>
                    <div className="space-y-2">
                      <Label htmlFor="niche" className="text-xs font-semibold text-blue-900">
                        Industry/Niche
                      </Label>
                      <Input
                        id="niche"
                        value={formData.niche}
                        onChange={(e) => setFormData({ ...formData, niche: e.target.value })}
                        placeholder="e.g., SaaS, E-commerce, Consulting"
                        disabled={loading}
                        className="border-blue-200 focus:border-blue-500"
                      />
                    </div>
                    <p className="text-xs text-blue-700">
                      Free: Not available. Pro: 50 leads/day. Elite: 500 leads/day
                    </p>
                  </div>
                )}
            </div>

            <div className="space-y-2">
                <Label htmlFor="calendlyLink" className="text-sm font-semibold text-slate-900">
                  Calendly link <span className="text-slate-400">(optional)</span>
                </Label>
              <Input
                  id="calendlyLink"
                type="url"
                  value={formData.calendlyLink}
                  onChange={(e) => setFormData({ ...formData, calendlyLink: e.target.value })}
                placeholder="https://cal.com/yourname"
                disabled={loading}
                  className="border-slate-200 focus:border-blue-500 focus:ring-blue-500"
                />
                <p className="text-xs text-slate-500">
                  Will be sent automatically to qualified leads who express interest
                </p>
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
                    className="w-full px-3 py-2 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-slate-50 disabled:text-slate-500"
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
                      className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-slate-300 rounded"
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
                  className="flex-1 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-semibold shadow-lg hover:shadow-xl transition-all"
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
