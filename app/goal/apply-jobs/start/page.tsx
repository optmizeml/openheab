export const dynamic = 'force-dynamic'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { ApplyJobsStartForm } from '@/components/executeos/apply-jobs-start'

export default async function ApplyJobsStartPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/auth/login')
  }

  return <ApplyJobsStartForm />
}
