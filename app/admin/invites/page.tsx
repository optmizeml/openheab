export const dynamic = 'force-dynamic'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { InviteCodeManager } from '@/components/admin/invite-code-manager'

export default async function InviteCodesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/auth/login')
  }

  // Server-side admin check (security)
  const adminEmails = (process.env.ADMIN_EMAILS || '').split(',').map(e => e.trim()).filter(Boolean)
  const firstAdminEmail = process.env.FIRST_ADMIN_EMAIL
  
  if (!adminEmails.length && !firstAdminEmail) {
    // No admin configured, deny access
    redirect('/home')
  }

  const isAdmin = adminEmails.includes(user.email || '') || user.email === firstAdminEmail

  if (!isAdmin) {
    redirect('/home')
  }

  // Get all invite codes
  const { data: inviteCodes } = await supabase
    .from('beta_invite_codes')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100)

  return <InviteCodeManager user={user} inviteCodes={inviteCodes || []} />
}
