/**
 * V13.6 — Install redirect. Logged in -> /app/routines?install=code&src=public. Else -> /public/landing?install=code
 */

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export default async function PublicRoutineInstallPage({
  params,
}: {
  params: Promise<{ templateCode: string }>
}) {
  const { templateCode } = await params
  if (!/^[a-zA-Z0-9]{6,16}$/.test(templateCode)) {
    redirect('/public/landing')
  }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (user) {
    redirect(`/app/routines?install=${templateCode}&src=public`)
  }
  redirect(`/public/landing?install=${templateCode}`)
}
