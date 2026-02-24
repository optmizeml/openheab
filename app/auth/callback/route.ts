export const dynamic = 'force-dynamic'
import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function GET(request: Request) {
  const requestUrl = new URL(request.url)
  const code = requestUrl.searchParams.get('code')
  const redirect = requestUrl.searchParams.get('redirect')
  const source = requestUrl.searchParams.get('source')
  const incident = requestUrl.searchParams.get('incident')
  const origin = requestUrl.origin

  if (code) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.exchangeCodeForSession(code)
    
    // PHASE 7: Track acquisition if from incident page
    if (user && source && incident) {
      try {
        const { trackAcquisition } = await import('@/lib/distribution/acquisition')
        // Get incident page ID from token
        const { data: incidentPage } = await supabase
          .from('incident_pages')
          .select('id')
          .eq('public_token', incident)
          .single()
        
        if (incidentPage) {
          await trackAcquisition(
            user.id,
            source as any,
            incidentPage.id,
            requestUrl.toString(),
            { incidentToken: incident }
          )
        }
      } catch (error) {
        // Non-fatal
        console.warn('Failed to track acquisition:', error)
      }
    }
  }

  // Redirect to specified page or default onboarding
  if (redirect) {
    return NextResponse.redirect(`${origin}${redirect}`)
  }

  // Redirect to simple onboarding (viral-grade, one screen)
  return NextResponse.redirect(`${origin}/onboarding/simple`)
}
