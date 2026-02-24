'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { formatTimeSaved } from '@/lib/utils/time-saved'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { CheckCircle2, XCircle, Loader2, ArrowRight, Heart, Share2, Link2 } from 'lucide-react'
import type { User } from '@supabase/supabase-js'

const ACTIVATION_KEYS = {
  first_task_completed: 'activation_first_task_completed',
  first_proof_viewed: 'activation_first_proof_viewed',
  first_share_clicked: 'activation_first_share_clicked',
}

interface FirstWinScreenProps {
  user: User
  actionsHandled: number
  timeSavedMinutes: number
  topActions: Array<{ summary: string; agent_name: string }>
  runId?: string
  goalId?: string
}

export function FirstWinScreen({
  user,
  actionsHandled,
  timeSavedMinutes,
  topActions,
  runId,
  goalId,
}: FirstWinScreenProps) {
  const router = useRouter()
  const supabase = createClient()
  const [feedback, setFeedback] = useState<'yes' | 'no' | null>(null)
  const [note, setNote] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [showFeedback, setShowFeedback] = useState(false)

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(ACTIVATION_KEYS.first_task_completed, 'true')
    }
  }, [])

  const handleContinue = async () => {
    if (!feedback) {
      setShowFeedback(true)
      return
    }

    setSubmitting(true)
    try {
      await supabase
        .from('identity_profiles')
        .update({
          first_win_completed: true,
          first_win_feedback: {
            was_helpful: feedback === 'yes',
            note: note.trim() || null,
            completed_at: new Date().toISOString(),
          },
        })
        .eq('user_id', user.id)

      router.push('/home')
    } catch (err: any) {
      alert(`Error: ${err.message || err}`)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-background to-muted/30 p-4">
      <Card className="w-full max-w-3xl shadow-xl border-0">
        <CardHeader className="text-center pb-8">
          <CardTitle className="text-2xl font-semibold mb-2">Handled.</CardTitle>
          <CardDescription className="text-base text-slate-600">
            Here is what happened. {actionsHandled} responsibilit{actionsHandled !== 1 ? 'ies' : 'y'} completed.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-8">
          {/* Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="rounded-lg border-2 border-green-200 bg-green-50/30 p-6 text-center">
              <p className="text-sm font-medium text-muted-foreground mb-2">Responsibilities Handled</p>
              <p className="text-4xl font-light text-green-700">{actionsHandled}</p>
            </div>
            <div className="rounded-lg border-2 border-blue-200 bg-blue-50/30 p-6 text-center">
              <p className="text-sm font-medium text-muted-foreground mb-2">Time Saved</p>
              <p className="text-4xl font-light text-blue-700">{formatTimeSaved(timeSavedMinutes)}</p>
            </div>
          </div>

          {/* Proof anchors + Share (Phase 7) */}
          {(runId || goalId) && (
            <div className="rounded-lg border-2 border-slate-200 bg-slate-50/50 p-4 space-y-3">
              <p className="text-sm font-medium text-slate-700 flex items-center gap-2">
                <Link2 className="h-4 w-4" />
                Proof & share
              </p>
              <div className="flex flex-wrap gap-2">
                {goalId && (
                  <Link
                    href={`/goals/${goalId}`}
                    onClick={() => typeof window !== 'undefined' && localStorage.setItem(ACTIVATION_KEYS.first_proof_viewed, 'true')}
                    className="inline-flex items-center gap-1.5 text-sm text-indigo-600 hover:underline"
                  >
                    View proof
                  </Link>
                )}
                {runId && goalId && (
                  <Link
                    href={`/goals/${goalId}/share`}
                    onClick={() => typeof window !== 'undefined' && localStorage.setItem(ACTIVATION_KEYS.first_share_clicked, 'true')}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:underline"
                  >
                    <Share2 className="h-4 w-4" />
                    Share result
                  </Link>
                )}
              </div>
            </div>
          )}

          {/* Top Actions */}
          {topActions.length > 0 && (
            <div>
              <h3 className="text-xl font-light mb-4 text-center">Top things I did</h3>
              <div className="space-y-3">
                {topActions.map((action, i) => (
                  <div key={i} className="flex items-start gap-4 p-5 rounded-lg border-2 bg-muted/20 hover:bg-muted/40 transition-colors">
                    <Badge variant="outline" className="mt-0.5 text-base px-3 py-1">#{i + 1}</Badge>
                    <div className="flex-1">
                      <p className="font-medium text-base">{action.summary}</p>
                      <p className="text-sm text-muted-foreground mt-1">via {action.agent_name}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Feedback Section */}
          <div className="border-t pt-8 space-y-6">
            <div className="text-center">
              <h3 className="text-xl font-light mb-2">Was this helpful?</h3>
              <p className="text-sm text-muted-foreground mb-4">
                Your feedback helps me learn what you prefer
              </p>
              {showFeedback && !feedback && (
                <p className="text-sm text-destructive mb-4">Please let me know!</p>
              )}
            </div>

            <div className="flex gap-4 justify-center">
              <Button
                onClick={() => setFeedback('yes')}
                variant={feedback === 'yes' ? 'default' : 'outline'}
                size="lg"
                className="gap-2 h-14 px-8"
              >
                {feedback === 'yes' ? (
                  <>
                    <Heart className="h-5 w-5 fill-current" />
                    Yes, thank you
                  </>
                ) : (
                  'Yes'
                )}
              </Button>
              <Button
                onClick={() => setFeedback('no')}
                variant={feedback === 'no' ? 'destructive' : 'outline'}
                size="lg"
                className="gap-2 h-14 px-8"
              >
                {feedback === 'no' ? (
                  <>
                    <XCircle className="h-5 w-5" />
                    Not quite
                  </>
                ) : (
                  'No'
                )}
              </Button>
            </div>

            {feedback && (
              <div>
                <Textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Tell me more (optional)..."
                  rows={3}
                  className="resize-none"
                />
              </div>
            )}

            <div className="space-y-3">
              <Button
                onClick={handleContinue}
                disabled={submitting || !feedback}
                className="w-full h-12 text-base"
                size="lg"
              >
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    Continue to Home
                    <ArrowRight className="ml-2 h-5 w-5" />
                  </>
                )}
              </Button>
              <p className="text-xs text-center text-muted-foreground">
                Keep Autopilot ON and I'll continue handling your day automatically
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
