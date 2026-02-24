/**
 * Operator Review Panel
 * Phase 4: DEV-only panel for reviewing beta runs
 */

'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { AlertCircle, CheckCircle2, Clock, XCircle, ExternalLink } from 'lucide-react'
import Link from 'next/link'
import { formatDistanceToNow } from 'date-fns'

export default function OperatorReviewPage() {
  const [runs, setRuns] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const supabase = createClient()

  useEffect(() => {
    loadRuns()
  }, [])

  const loadRuns = async () => {
    try {
      // Get last 24h beta runs
      const yesterday = new Date()
      yesterday.setDate(yesterday.getDate() - 1)

      const { data: goals } = await supabase
        .from('goals')
        .select(`
          id,
          intent_text,
          status,
          outcome_status,
          outcome_notes,
          created_at,
          execution_runs (
            id,
            status,
            started_at,
            ended_at,
            error
          )
        `)
        .gte('created_at', yesterday.toISOString())
        .order('created_at', { ascending: false })
        .limit(50)

      if (goals) {
        // Flatten and format
        const formattedRuns = goals.flatMap((goal: any) => {
          const runs = (goal.execution_runs as any[]) || []
          return runs.map((run: any) => ({
            goalId: goal.id,
            runId: run.id,
            intentText: goal.intent_text,
            status: goal.status,
            outcomeStatus: goal.outcome_status,
            outcomeNotes: goal.outcome_notes,
            runStatus: run.status,
            startedAt: run.started_at,
            endedAt: run.ended_at,
            error: run.error,
            createdAt: goal.created_at,
          }))
        })

        setRuns(formattedRuns)
      }
    } catch (error) {
      console.error('Failed to load runs:', error)
    } finally {
      setLoading(false)
    }
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'success':
      case 'completed':
        return <Badge className="bg-green-100 text-green-800">Success</Badge>
      case 'partial':
        return <Badge className="bg-yellow-100 text-yellow-800">Partial</Badge>
      case 'blocked':
      case 'paused':
        return <Badge className="bg-orange-100 text-orange-800">Blocked</Badge>
      case 'failed':
        return <Badge className="bg-red-100 text-red-800">Failed</Badge>
      default:
        return <Badge variant="outline">{status}</Badge>
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'success':
      case 'completed':
        return <CheckCircle2 className="h-4 w-4 text-green-600" />
      case 'partial':
        return <Clock className="h-4 w-4 text-yellow-600" />
      case 'blocked':
      case 'paused':
        return <AlertCircle className="h-4 w-4 text-orange-600" />
      case 'failed':
        return <XCircle className="h-4 w-4 text-red-600" />
      default:
        return <Clock className="h-4 w-4 text-slate-400" />
    }
  }

  // Filter runs by issues
  const failures = runs.filter(r => r.outcomeStatus === 'failed' || r.status === 'failed')
  const partials = runs.filter(r => r.outcomeStatus === 'partial')
  const blocked = runs.filter(r => r.outcomeStatus === 'blocked' || r.status === 'paused')

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 p-8">
        <div className="max-w-6xl mx-auto">
          <div className="text-center">Loading...</div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Operator Review</h1>
            <p className="text-slate-600 mt-1">Last 24 hours of beta runs</p>
          </div>
          <Button onClick={loadRuns} variant="outline">
            Refresh
          </Button>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600">Total Runs</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{runs.length}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600">Failures</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-red-600">{failures.length}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600">Partial</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-yellow-600">{partials.length}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600">Blocked</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-orange-600">{blocked.length}</div>
            </CardContent>
          </Card>
        </div>

        {/* Issues Section */}
        {(failures.length > 0 || partials.length > 0 || blocked.length > 0) && (
          <Card>
            <CardHeader>
              <CardTitle>Issues Requiring Attention</CardTitle>
              <CardDescription>Failures, partial outcomes, and blocked runs</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {[...failures, ...partials, ...blocked].slice(0, 10).map((run) => (
                  <div
                    key={`${run.goalId}-${run.runId}`}
                    className="flex items-start justify-between p-4 border rounded-lg"
                  >
                    <div className="flex items-start gap-3 flex-1">
                      {getStatusIcon(run.outcomeStatus || run.status)}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-medium text-slate-900 truncate">
                            {run.intentText || 'Untitled'}
                          </span>
                          {getStatusBadge(run.outcomeStatus || run.status)}
                        </div>
                        {run.outcomeNotes && (
                          <p className="text-sm text-slate-600 mt-1">{run.outcomeNotes}</p>
                        )}
                        {run.error && (
                          <p className="text-sm text-red-600 mt-1">Error: {run.error}</p>
                        )}
                        <p className="text-xs text-slate-500 mt-2">
                          {formatDistanceToNow(new Date(run.createdAt), { addSuffix: true })}
                        </p>
                      </div>
                    </div>
                    <Link href={`/app?goal=${run.goalId}`}>
                      <Button variant="outline" size="sm">
                        <ExternalLink className="h-4 w-4 mr-1" />
                        View
                      </Button>
                    </Link>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* All Runs */}
        <Card>
          <CardHeader>
            <CardTitle>All Runs (Last 24h)</CardTitle>
            <CardDescription>Complete list of beta runs</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {runs.map((run) => (
                <div
                  key={`${run.goalId}-${run.runId}`}
                  className="flex items-center justify-between p-3 border rounded-lg hover:bg-slate-50"
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    {getStatusIcon(run.outcomeStatus || run.status)}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-slate-900 truncate">
                          {run.intentText || 'Untitled'}
                        </span>
                        {getStatusBadge(run.outcomeStatus || run.status)}
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        {formatDistanceToNow(new Date(run.createdAt), { addSuffix: true })}
                      </p>
                    </div>
                  </div>
                  <Link href={`/app?goal=${run.goalId}`}>
                    <Button variant="ghost" size="sm">
                      <ExternalLink className="h-4 w-4" />
                    </Button>
                  </Link>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
