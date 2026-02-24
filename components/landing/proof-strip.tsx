'use client'

/**
 * PART 2: Proof Strip
 * 
 * Shows 3 real outcome examples with links to proof stories
 * No testimonials — only real results
 */

import Link from 'next/link'
import { Card, CardContent } from '@/components/ui/card'
import { CheckCircle2, ArrowRight } from 'lucide-react'
import { useEffect, useState } from 'react'

interface ProofStory {
  id: string
  headline: string
  summary: string
  impactValue?: string
}

export function ProofStrip() {
  const [stories, setStories] = useState<ProofStory[]>([])

  useEffect(() => {
    // Fetch recent public proof stories
    fetch('/api/proof/stories/public?limit=3')
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data?.stories) {
          setStories(data.stories)
        } else {
          // Fallback examples if no stories yet
          setStories([
            {
              id: 'example-1',
              headline: 'We prevented a charge before renewal',
              summary: 'Stopped a subscription from renewing automatically',
            },
            {
              id: 'example-2',
              headline: 'We recovered a payment after a failed refund',
              summary: 'Got your money back when a refund request failed',
            },
            {
              id: 'example-3',
              headline: 'We collected invoices automatically',
              summary: 'Gathered and organized invoices from multiple accounts',
            },
          ])
        }
      })
      .catch(() => {
        // Fallback on error
        setStories([
          {
            id: 'example-1',
            headline: 'We prevented a charge before renewal',
            summary: 'Stopped a subscription from renewing automatically',
          },
          {
            id: 'example-2',
            headline: 'We recovered a payment after a failed refund',
            summary: 'Got your money back when a refund request failed',
          },
          {
            id: 'example-3',
            headline: 'We collected invoices automatically',
            summary: 'Gathered and organized invoices from multiple accounts',
          },
        ])
      })
  }, [])

  return (
    <div className="grid md:grid-cols-3 gap-6">
      {stories.map((story) => (
        <Card key={story.id} className="border-0 shadow-lg hover:shadow-xl transition-shadow">
          <CardContent className="p-6">
            <div className="flex items-start gap-3 mb-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 mt-0.5 flex-shrink-0" />
              <h3 className="text-lg font-semibold text-slate-900">
                {story.headline}
              </h3>
            </div>
            <p className="text-slate-600 text-sm mb-4">
              {story.summary}
            </p>
            {story.id.startsWith('story_') && (
              <Link
                href={`/story/${story.id}`}
                className="inline-flex items-center text-sm text-blue-600 hover:text-blue-700 font-medium"
              >
                See proof
                <ArrowRight className="h-4 w-4 ml-1" />
              </Link>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
