/**
 * PHASE 5: Trust Feed - Activity Page
 * 
 * Shows recent ProofStories (private only)
 * Chronological feed showing ongoing value accumulation
 */

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { CheckCircle2, Clock } from 'lucide-react'
import { ProofStoryShareCard } from '@/components/executeos/proof-story-share-card'
import { InitiativeFeed } from '@/components/initiative/initiative-feed'

export default async function ActivityPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  if (!user) {
    redirect('/auth/login')
  }
  
  const userId = user.id
  
  // Fetch user's proof stories (private only for activity feed)
  const { data: stories, error } = await supabase
    .from('proof_stories')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50)
  
  if (error) {
    console.error('Failed to fetch proof stories:', error)
  }
  
  const storiesList = stories || []

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-900 mb-2">Activity</h1>
          <p className="text-slate-600">Your completed tasks and proof stories</p>
        </div>

        {/* Initiative Feed - Proactive work completed automatically */}
        <div className="mb-8">
          <InitiativeFeed userId={userId} limit={10} showSummary={true} />
        </div>

        {storiesList.length === 0 ? (
          <Card className="border-0 shadow-lg">
            <CardContent className="py-12 text-center">
              <CheckCircle2 className="h-12 w-12 text-slate-300 mx-auto mb-4" />
              <p className="text-slate-600 mb-2">No activity yet</p>
              <p className="text-sm text-slate-500">Completed tasks will appear here as proof stories</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {storiesList.map((story) => (
              <Card key={story.id} className="border-0 shadow-lg">
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <CardTitle className="text-xl mb-2">{story.headline}</CardTitle>
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="outline" className="text-xs">
                          {story.outcome_type.replace(/_/g, ' ')}
                        </Badge>
                        <span className="text-xs text-slate-500">
                          {new Date(story.created_at).toLocaleDateString()}
                        </span>
                        {story.monitor_triggered && (
                          <Badge variant="outline" className="text-xs bg-blue-50 text-blue-700 border-blue-200">
                            Automated
                          </Badge>
                        )}
                      </div>
                    </div>
                    {/* PHASE 4: Share action */}
                    <ProofStoryShareCard storyId={story.id} visibility={story.visibility} />
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-slate-700 mb-4">{story.summary}</p>
                  {story.impact_value && (
                    <div className="flex items-center gap-2 text-sm text-slate-600">
                      <Clock className="h-4 w-4" />
                      <span>{story.impact_value}</span>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
