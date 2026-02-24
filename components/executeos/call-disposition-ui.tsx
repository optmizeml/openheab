/**
 * Call Disposition UI Component
 * 
 * PHASE 1A: UI for manual call outcome capture
 */

'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Phone, CheckCircle2, XCircle, Clock, AlertCircle } from 'lucide-react'

interface CallDispositionUIProps {
  callLogId: string
  phoneNumber: string
  onDispositionSaved?: () => void
}

const DISPOSITIONS = [
  { value: 'answered', label: 'Answered', icon: CheckCircle2, color: 'green' },
  { value: 'voicemail', label: 'Voicemail', icon: Phone, color: 'blue' },
  { value: 'busy', label: 'Busy', icon: XCircle, color: 'yellow' },
  { value: 'no-answer', label: 'No Answer', icon: Clock, color: 'gray' },
  { value: 'interested', label: 'Interested', icon: CheckCircle2, color: 'green' },
  { value: 'not-interested', label: 'Not Interested', icon: XCircle, color: 'red' },
  { value: 'callback-requested', label: 'Callback Requested', icon: Clock, color: 'blue' },
  { value: 'wrong-number', label: 'Wrong Number', icon: AlertCircle, color: 'yellow' },
  { value: 'do-not-call', label: 'Do Not Call', icon: XCircle, color: 'red' },
]

export function CallDispositionUI({ callLogId, phoneNumber, onDispositionSaved }: CallDispositionUIProps) {
  const [selectedDisposition, setSelectedDisposition] = useState<string | null>(null)
  const [notes, setNotes] = useState('')
  const [followUpRequired, setFollowUpRequired] = useState(false)
  const [followUpDate, setFollowUpDate] = useState('')
  const [followUpNotes, setFollowUpNotes] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSave = async () => {
    if (!selectedDisposition) return

    setLoading(true)
    try {
      const response = await fetch('/api/voice/disposition', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          callLogId,
          disposition: selectedDisposition,
          notes,
          followUpRequired,
          followUpDate: followUpDate || undefined,
          followUpNotes: followUpNotes || undefined,
        }),
      })

      if (response.ok) {
        onDispositionSaved?.()
      } else {
        const error = await response.json()
        alert(`Failed to save disposition: ${error.message || 'Please try again'}`)
      }
    } catch (error: any) {
      alert(`Failed to save disposition: ${error.message || 'Please try again'}`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card className="p-6">
      <div className="space-y-4">
        <div>
          <h3 className="text-lg font-semibold text-slate-900 mb-1">Call Outcome</h3>
          <p className="text-sm text-slate-600">Phone: {phoneNumber}</p>
        </div>

        <div>
          <label className="text-sm font-medium text-slate-700 mb-2 block">Disposition</label>
          <div className="grid grid-cols-3 gap-2">
            {DISPOSITIONS.map((disp) => {
              const Icon = disp.icon
              return (
                <Button
                  key={disp.value}
                  variant={selectedDisposition === disp.value ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setSelectedDisposition(disp.value)}
                  className="flex items-center gap-2"
                >
                  <Icon className="h-4 w-4" />
                  {disp.label}
                </Button>
              )
            })}
          </div>
        </div>

        <div>
          <label className="text-sm font-medium text-slate-700 mb-2 block">Notes</label>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Add any notes about the call..."
            className="min-h-[100px]"
          />
        </div>

        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="followUp"
            checked={followUpRequired}
            onChange={(e) => setFollowUpRequired(e.target.checked)}
            className="h-4 w-4"
          />
          <label htmlFor="followUp" className="text-sm text-slate-700">
            Follow-up required
          </label>
        </div>

        {followUpRequired && (
          <div className="space-y-2">
            <input
              type="date"
              value={followUpDate}
              onChange={(e) => setFollowUpDate(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-md"
            />
            <Textarea
              value={followUpNotes}
              onChange={(e) => setFollowUpNotes(e.target.value)}
              placeholder="Follow-up notes..."
              className="min-h-[80px]"
            />
          </div>
        )}

        <Button
          onClick={handleSave}
          disabled={!selectedDisposition || loading}
          className="w-full"
        >
          {loading ? 'Saving...' : 'Save Disposition'}
        </Button>
      </div>
    </Card>
  )
}
