/**
 * INITIATIVE ENGINE - Initiative Feed Component
 * 
 * PHASE 7: Display chronological feed of proactive actions
 */

'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { CheckCircle2, RefreshCw, Shield, Clock, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import type { InitiativeFeedItem, FeedType } from '@/lib/initiative/initiative-feed'

interface InitiativeFeedProps {
  userId: string
  limit?: number
  showSummary?: boolean
}

export function InitiativeFeed({ userId, limit = 20, showSummary = true }: InitiativeFeedProps) {
  const [feed, setFeed] = useState<InitiativeFeedItem[]>([])
  const [summary, setSummary] = useState<{
    handled: number
    followedUp: number
    prevented: number
    total: number
  } | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadFeed()
  }, [userId, limit])

  async function loadFeed() {
    try {
      const response = await fetch(`/api/initiative/feed?limit=${limit}&summary=${showSummary}`)
      const data = await response.json()

      if (data.success) {
        setFeed(data.feed || [])
        if (data.summary) {
          setSummary(data.summary)
        }
      }
    } catch (error) {
      console.error('Failed to load initiative feed:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5" />
            Initiative Feed
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8">
            <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        </CardContent>
      </Card>
    )
  }

  if (feed.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5" />
            Initiative Feed
          </CardTitle>
          <CardDescription>
            Proactive work completed automatically
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-muted-foreground">
            <p>No proactive actions yet.</p>
            <p className="text-sm mt-2">ExecutionOS will notify you when it handles things automatically.</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-5 w-5" />
          Initiative Feed
        </CardTitle>
        <CardDescription>
          Proactive work completed automatically
        </CardDescription>
      </CardHeader>
      <CardContent>
        {showSummary && summary && (
          <div className="grid grid-cols-3 gap-4 mb-6">
            <div className="text-center">
              <div className="text-2xl font-bold text-green-600">{summary.handled}</div>
              <div className="text-sm text-muted-foreground">Handled</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-blue-600">{summary.followedUp}</div>
              <div className="text-sm text-muted-foreground">Followed Up</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-purple-600">{summary.prevented}</div>
              <div className="text-sm text-muted-foreground">Prevented</div>
            </div>
          </div>
        )}

        <div className="space-y-4">
          {feed.map((item) => (
            <FeedItem key={item.id} item={item} />
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

function FeedItem({ item }: { item: InitiativeFeedItem }) {
  const icon = getIconForFeedType(item.feedType)
  const color = getColorForFeedType(item.feedType)

  return (
    <div className="flex gap-4 p-4 rounded-lg border bg-card">
      <div className={cn('flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center', color.bg)}>
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1">
            <h4 className="font-medium">{item.title}</h4>
            <p className="text-sm text-muted-foreground mt-1">{item.description}</p>
            {item.domain && (
              <Badge variant="outline" className="mt-2">
                {item.domain}
              </Badge>
            )}
          </div>
          <div className="text-xs text-muted-foreground whitespace-nowrap">
            {formatTimeAgo(item.occurredAt)}
          </div>
        </div>
      </div>
    </div>
  )
}

function getIconForFeedType(type: FeedType) {
  switch (type) {
    case 'handled_automatically':
      return <CheckCircle2 className="h-5 w-5 text-green-600" />
    case 'followed_up_automatically':
      return <RefreshCw className="h-5 w-5 text-blue-600" />
    case 'prevented_automatically':
      return <Shield className="h-5 w-5 text-purple-600" />
    default:
      return <Sparkles className="h-5 w-5" />
  }
}

function getColorForFeedType(type: FeedType): { bg: string } {
  switch (type) {
    case 'handled_automatically':
      return { bg: 'bg-green-100' }
    case 'followed_up_automatically':
      return { bg: 'bg-blue-100' }
    case 'prevented_automatically':
      return { bg: 'bg-purple-100' }
    default:
      return { bg: 'bg-gray-100' }
  }
}

function formatTimeAgo(date: Date): string {
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMins = Math.floor(diffMs / (1000 * 60))
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60))
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))

  if (diffMins < 1) {
    return 'Just now'
  } else if (diffMins < 60) {
    return `${diffMins}m ago`
  } else if (diffHours < 24) {
    return `${diffHours}h ago`
  } else if (diffDays < 7) {
    return `${diffDays}d ago`
  } else {
    return date.toLocaleDateString()
  }
}
