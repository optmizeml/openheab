/**
 * PHASE 1 & 4: Incident Page
 * 
 * Public page showing what was prevented
 * Problem-aware mode for recipients
 */

import { createClient } from '@/lib/supabase/server'
import { getIncidentPageByToken, trackIncidentShare } from '@/lib/distribution/incident-pages'
import { getSharingOptions } from '@/lib/distribution/sharing'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Shield, CheckCircle2, FileText, Share2, Copy, Check } from 'lucide-react'
import { IncidentPageClient } from '@/components/distribution/incident-page-client'
import { trackAcquisition } from '@/lib/distribution/acquisition'
import { cookies } from 'next/headers'

interface PageProps {
  params: {
    token: string
  }
  searchParams: {
    source?: string
  }
}

export default async function IncidentPage({ params, searchParams }: PageProps) {
  const incident = await getIncidentPageByToken(params.token)
  
  if (!incident) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50 flex items-center justify-center p-4">
        <Card className="max-w-md w-full">
          <CardContent className="p-6 text-center">
            <p className="text-slate-600">Incident page not found</p>
          </CardContent>
        </Card>
      </div>
    )
  }
  
  // Track acquisition if user signs up from this page
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  if (user && searchParams.source) {
    // Check if we've already tracked this user
    const { data: existing } = await supabase
      .from('acquisition_tracking')
      .select('id')
      .eq('user_id', user.id)
      .eq('incident_page_id', incident.id)
      .single()
    
    if (!existing) {
      await trackAcquisition(
        user.id,
        searchParams.source as any,
        incident.id,
        undefined,
        { incidentToken: params.token }
      )
    }
  } else if (!user) {
    // Track view for anonymous users (for analytics)
    // Store in session or cookie to track if they sign up later
  }
  
  const sharingOptions = getSharingOptions(incident)
  
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* PHASE 4: Problem-aware header */}
        <div className="text-center mb-8">
          <h1 className="text-4xl md:text-5xl font-bold text-slate-900 mb-4">
            {getProblemAwareTitle(incident.preventedCategory)}
          </h1>
          <p className="text-xl text-slate-700">
            {incident.generalizedDescription}
          </p>
        </div>
        
        {/* PHASE 5: Trust Propagation */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-emerald-600" />
              What happened
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-slate-700">{incident.generalizedDescription}</p>
          </CardContent>
        </Card>
        
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-blue-600" />
              How it was confirmed
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-slate-700">
              This was verified automatically with proof anchors. The protection was confirmed before any charge occurred.
            </p>
          </CardContent>
        </Card>
        
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-purple-600" />
              Why it matters
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-slate-700">
              ExecutionOS watches accounts continuously and handles issues automatically. No manual checking required.
            </p>
          </CardContent>
        </Card>
        
        {/* PHASE 2: Contextual Sharing */}
        <Card>
          <CardHeader>
            <CardTitle>Share this outcome</CardTitle>
          </CardHeader>
          <CardContent>
            <IncidentPageClient
              incident={incident}
              sharingOptions={sharingOptions}
            />
          </CardContent>
        </Card>
        
        {/* CTA */}
        {!user && (
          <div className="mt-8 text-center">
            <Button
              asChild
              size="lg"
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              <a href={`/auth/login?redirect=/prevented/${params.token}&source=outcome&incident=${params.token}`}>
                Get this protection for your accounts
              </a>
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * Get problem-aware title based on category
 */
function getProblemAwareTitle(category: string): string {
  const titles: Record<string, string> = {
    'subscription_renewal': 'Subscription Renewal Prevented',
    'billing_issue': 'Billing Issue Handled',
    'refund_problem': 'Refund Recovered',
    'duplicate_charge': 'Duplicate Charge Prevented',
    'price_increase': 'Price Increase Detected',
    'unused_subscription': 'Unused Subscription Canceled',
  }
  
  return titles[category] || 'Issue Prevented'
}
