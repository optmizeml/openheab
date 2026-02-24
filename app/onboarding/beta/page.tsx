export const dynamic = 'force-dynamic'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { BetaOnboardingFlow } from '@/components/onboarding/beta-onboarding-flow'

export default async function BetaOnboardingPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/auth/login')
  }

  // Check if identity profile exists
  const { data: profile } = await supabase
    .from('identity_profiles')
    .select('user_id, onboarding_completed_at, first_win_completed')
    .eq('user_id', user.id)
    .single()

  if (!profile) {
    // No profile yet, redirect to identity setup
    redirect('/onboarding')
  }

  // If onboarding already completed, redirect to home or first win
  if (profile.onboarding_completed_at && profile.first_win_completed) {
    redirect('/home')
  }

  if (profile.onboarding_completed_at && !profile.first_win_completed) {
    redirect('/onboarding/first-win')
  }

  return <BetaOnboardingFlow user={user} profile={profile} />
}
