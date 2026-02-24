/**
 * PHASE 3: Public Proof Story Page
 * 
 * Route: /story/{id}
 * No login required.
 * Shows: What was handled, How it was confirmed, Why it matters
 */

import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { CheckCircle2, Shield, Clock } from 'lucide-react'

interface PageProps {
  params: {
    id: string
  }
}

export default async function StoryPage({ params }: PageProps) {
  const supabase = await createClient()
  
  // PHASE 3: Fetch story (public access for link visibility)
  const { data: story, error } = await supabase
    .from('proof_stories')
    .select('*')
    .eq('id', params.id)
    .eq('visibility', 'link')
    .single()
  
  if (error || !story) {
    notFound()
  }
  
  const proofData = (story.proof_data || {}) as Record<string, unknown>
  const proofAnchorCount = (proofData.proofAnchorCount as number) || 0
  const sideEffectCount = (proofData.sideEffectCount as number) || 0
  
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-white rounded-full shadow-sm border border-slate-200 mb-4">
            <Shield className="h-4 w-4 text-indigo-600" />
            <span className="text-sm font-medium text-slate-700">Handled by OpenHeab</span>
          </div>
          <h1 className="text-4xl font-bold text-slate-900 mb-2">{story.headline}</h1>
          {story.impact_value && (
            <p className="text-lg text-slate-600">{story.impact_value}</p>
          )}
        </div>

        {/* What was handled */}
        <Card className="mb-6 border-0 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              What was handled
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-slate-700 leading-relaxed">{story.summary}</p>
          </CardContent>
        </Card>

        {/* How it was confirmed */}
        {proofAnchorCount > 0 && (
          <Card className="mb-6 border-0 shadow-lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-blue-600" />
                How it was confirmed
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">
                    {proofAnchorCount} proof point{proofAnchorCount !== 1 ? 's' : ''}
                  </Badge>
                  <span className="text-sm text-slate-600">Verified and confirmed</span>
                </div>
                {sideEffectCount > 0 && (
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
                      {sideEffectCount} action{sideEffectCount !== 1 ? 's' : ''} completed
                    </Badge>
                  </div>
                )}
                <p className="text-sm text-slate-600 mt-2">
                  This outcome was verified through automated proof collection and confirmation steps.
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Why it matters */}
        {story.impact_value && (
          <Card className="mb-6 border-0 shadow-lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-5 w-5 text-purple-600" />
                Why it matters
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-slate-700 leading-relaxed">{story.impact_value}</p>
            </CardContent>
          </Card>
        )}

        {/* Footer */}
        <div className="text-center mt-12 pt-8 border-t border-slate-200">
          <p className="text-sm text-slate-500">
            OpenHeab verified this outcome.
          </p>
          <p className="text-xs text-slate-400 mt-2">
            No personal information or credentials are included in this story.
          </p>
        </div>
      </div>
    </div>
  )
}
