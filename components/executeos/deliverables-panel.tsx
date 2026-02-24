'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  FileText,
  Copy,
  Download,
  CheckCircle2,
  List,
  Calendar,
  Clipboard,
  FileCheck,
  Loader2,
} from 'lucide-react'

interface Deliverable {
  id: string
  type: string
  title: string
  content_json?: Record<string, any>
  content_text?: string
  status: 'active' | 'completed' | 'archived'
  created_at: string
}

interface DeliverablesPanelProps {
  goalId: string
}

export function DeliverablesPanel({ goalId }: DeliverablesPanelProps) {
  const [deliverables, setDeliverables] = useState<Deliverable[]>([])
  const [loading, setLoading] = useState(true)
  const [copying, setCopying] = useState<string | null>(null)

  useEffect(() => {
    fetchDeliverables()
    
    // Poll for new deliverables
    const interval = setInterval(fetchDeliverables, 3000)
    return () => clearInterval(interval)
  }, [goalId])

  const fetchDeliverables = async () => {
    try {
      const response = await fetch(`/api/goals/${goalId}/deliverables`)
      if (response.ok) {
        const { deliverables: data } = await response.json()
        setDeliverables(data || [])
      }
    } catch (error) {
      console.error('Error fetching deliverables:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleCopy = async (deliverable: Deliverable) => {
    setCopying(deliverable.id)
    try {
      const text = formatDeliverableContent(deliverable)
      await navigator.clipboard.writeText(text)
      // Show brief success feedback
      setTimeout(() => setCopying(null), 1000)
    } catch (error) {
      console.error('Error copying:', error)
      setCopying(null)
    }
  }

  const handleDownload = (deliverable: Deliverable) => {
    const text = formatDeliverableContent(deliverable)
    const blob = new Blob([text], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${deliverable.title.replace(/\s+/g, '-')}.txt`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const handleMarkDone = async (deliverableId: string) => {
    try {
      const response = await fetch(`/api/goals/${goalId}/deliverables`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deliverableId,
          status: 'completed',
        }),
      })

      if (response.ok) {
        fetchDeliverables()
      }
    } catch (error) {
      console.error('Error updating deliverable:', error)
    }
  }

  const formatDeliverableContent = (deliverable: Deliverable): string => {
    if (deliverable.content_text) {
      return deliverable.content_text
    }

    if (deliverable.content_json) {
      if (deliverable.type === 'list' && deliverable.content_json.leads) {
        return deliverable.content_json.leads
          .map((lead: any) => `${lead.email},${lead.name || ''},${lead.company || ''}`)
          .join('\n')
      }

      if (deliverable.type === 'list' && deliverable.content_json.ideas) {
        return deliverable.content_json.ideas.join('\n')
      }

      if (deliverable.type === 'next_actions' && deliverable.content_json.actions) {
        return deliverable.content_json.actions.join('\n')
      }

      if (deliverable.type === 'template' && deliverable.content_json.initial) {
        return `Subject: ${deliverable.content_json.initial.subject}\n\n${deliverable.content_json.initial.body}`
      }

      if (deliverable.type === 'script' && deliverable.content_json.posts) {
        return deliverable.content_json.posts
          .map((post: any) => `Post ${post.id}:\n${post.content}\n`)
          .join('\n---\n\n')
      }

      return JSON.stringify(deliverable.content_json, null, 2)
    }

    return deliverable.title
  }

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'plan':
        return <FileText className="h-4 w-4" />
      case 'list':
        return <List className="h-4 w-4" />
      case 'draft':
        return <FileText className="h-4 w-4" />
      case 'template':
        return <Clipboard className="h-4 w-4" />
      case 'script':
        return <FileText className="h-4 w-4" />
      case 'schedule':
        return <Calendar className="h-4 w-4" />
      case 'next_actions':
        return <FileCheck className="h-4 w-4" />
      default:
        return <FileText className="h-4 w-4" />
    }
  }

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'plan':
        return 'bg-blue-100 text-blue-700 border-blue-200'
      case 'list':
        return 'bg-emerald-100 text-emerald-700 border-emerald-200'
      case 'draft':
        return 'bg-purple-100 text-purple-700 border-purple-200'
      case 'template':
        return 'bg-amber-100 text-amber-700 border-amber-200'
      case 'script':
        return 'bg-indigo-100 text-indigo-700 border-indigo-200'
      case 'schedule':
        return 'bg-pink-100 text-pink-700 border-pink-200'
      case 'next_actions':
        return 'bg-slate-100 text-slate-700 border-slate-200'
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200'
    }
  }

  if (loading) {
    return (
      <Card className="border-0 shadow-xl bg-white/80 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="text-xl font-bold text-slate-900">Deliverables</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
          </div>
        </CardContent>
      </Card>
    )
  }

  if (deliverables.length === 0) {
    return (
      <Card className="border-0 shadow-xl bg-white/80 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="text-xl font-bold text-slate-900">Deliverables</CardTitle>
          <CardDescription className="text-slate-600">
            Tangible outputs from this goal
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8">
            <FileText className="h-12 w-12 mx-auto mb-3 text-slate-300" />
            <p className="text-sm text-slate-500">No deliverables yet</p>
            <p className="text-xs text-slate-400 mt-1">Deliverables will appear as the goal progresses</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="border-0 shadow-xl bg-white/80 backdrop-blur-sm">
      <CardHeader>
        <CardTitle className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <FileText className="h-5 w-5 text-slate-600" />
          Deliverables
        </CardTitle>
        <CardDescription className="text-slate-600">
          {deliverables.length} deliverable{deliverables.length !== 1 ? 's' : ''} ready
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {deliverables.map((deliverable) => (
            <div
              key={deliverable.id}
              className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-slate-50 transition-colors"
            >
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="flex items-start gap-3 flex-1">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${getTypeColor(deliverable.type)}`}>
                    {getTypeIcon(deliverable.type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="text-sm font-semibold text-slate-900 mb-1">
                      {deliverable.title}
                    </h4>
                    <Badge
                      variant="outline"
                      className={`text-xs ${getTypeColor(deliverable.type)}`}
                    >
                      {deliverable.type.replace(/_/g, ' ')}
                    </Badge>
                  </div>
                </div>
                {deliverable.status === 'completed' && (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 flex-shrink-0" />
                )}
              </div>

              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleCopy(deliverable)}
                  disabled={copying === deliverable.id}
                  className="flex-1 border-slate-200 hover:bg-slate-100"
                >
                  {copying === deliverable.id ? (
                    <>
                      <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3 mr-1" />
                      Copy
                    </>
                  )}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleDownload(deliverable)}
                  className="flex-1 border-slate-200 hover:bg-slate-100"
                >
                  <Download className="h-3 w-3 mr-1" />
                  Download
                </Button>
                {deliverable.status === 'active' && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleMarkDone(deliverable.id)}
                    className="text-slate-600 hover:text-emerald-600 hover:bg-emerald-50"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
