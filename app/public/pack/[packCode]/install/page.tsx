/**
 * V13.7 — Pack install redirect. Logged in -> /app/packs?install=code&src=public. Else -> /public/landing?install_pack=code
 */

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { validatePackCode } from '@/lib/v13_7/pack-engine'

export const dynamic = 'force-dynamic'

export default async function PublicPackInstallPage({
  params,
}: {
  params: Promise<{ packCode: string }>
}) {
  const { packCode } = await params
  if (!validatePackCode(packCode)) redirect('/public/landing')
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (user) redirect(`/app/packs?install=${packCode}&src=public`)
  redirect(`/public/landing?install_pack=${packCode}`)
}
