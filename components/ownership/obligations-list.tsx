/**
 * PERMANENT OWNERSHIP LAYER - Obligations List
 * 
 * PHASE 2: Show obligations with consumer-friendly language
 */

'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Shield, CheckCircle2, Clock, Eye } from 'lucide-react'
import { transformObligationTitle } from '@/lib/ownership/language-transformer'

interface Obligation {
  id: string
  title: string
  category: string
  recurrence?: string
  nextExpectedAt?: string
  status: 'watching' | 'handled_automatically' | 'will_check' | 'waiting_for_next_cycle'
}

interface ObligationsListProps {
  userId: string
}

export function ObligationsList({ userId }: ObligationsListProps) {
  const [obligations, setObligations] = useState<Obligation[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadObligations()
  }, [userId])

  async function loadObligations() {
    try {
      const res = await fetch('/api/ownership/obligations')
      if (res.ok) {
        const data = await res.json()
        setObligations(data.obligations || [])
      }
    } catch (error) {
      console.error('Failed to load obligations:', error)
    } finally {
      setLoading(false)
    }
  }

  function getStatusLabel(obligation: Obligation): string {
    switch (obligation.status) {
      case 'watching':
        return 'Watching'
      case 'handled_automatically':
        return 'Handled automatically'
      case 'will_check':
        return 'Will check again'
      case 'waiting_for_next_cycle':
        return 'Waiting for next cycle'
      default:
        return 'Watching'
    }
  }

  function getStatusIcon(status: Obligation['status']) {
    switch (status) {
      case 'watching':
        return <Eye className="h-4 w-4 text-blue-600" />
      case 'handled_automatically':
        return <CheckCircle2 className="h-4 w-4 text-emerald-600" />
      case 'will_check':
        return <Clock className="h-4 w-4 text-amber-600" />
      case 'waiting_for_next_cycle':
        return <Clock className="h-4 w-4 text-slate-400" />
      default:
        return <Shield className="h-4 w-4 text-indigo-600" />
    }
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="flex items-center justify-center">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-indigo-600"></div>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (obligations.length === 0) {
    return null
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Things you no longer need to remember</CardTitle>
        <CardDescription>
          We're handling these for you automatically
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {obligations.map((obligation) => (
            <div
              key={obligation.id}
              className="flex items-start justify-between p-4 border rounded-lg hover:bg-slate-50 transition-colors"
            >
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  {getStatusIcon(obligation.status)}
                  <h4 className="font-medium text-slate-900">{transformObligationTitle(obligation.title)}</h4>
                </div>
                <div className="flex items-center gap-2 mt-2">
                  <Badge variant="outline" className="text-xs">
                    {getStatusLabel(obligation)}
                  </Badge>
                  {obligation.nextExpectedAt && (
                    <span className="text-xs text-slate-500">
                      Next: {new Date(obligation.nextExpectedAt).toLocaleDateString()}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
