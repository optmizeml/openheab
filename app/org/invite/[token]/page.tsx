/**
 * PHASE 7: Accept Organization Invite
 */

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { getInviteByToken, acceptInvite } from '@/lib/organizations/invites'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { CheckCircle2, XCircle } from 'lucide-react'
import { AcceptInviteForm } from '@/components/organizations/accept-invite-form'

interface PageProps {
  params: {
    token: string
  }
}

export default async function AcceptInvitePage({ params }: PageProps) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  const invite = await getInviteByToken(params.token)
  
  if (!invite) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50 flex items-center justify-center p-4">
        <Card className="max-w-md w-full border-0 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-red-900">
              <XCircle className="h-5 w-5" />
              Invalid Invite
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-slate-600">
              This invite link is invalid or has expired. Please request a new invite.
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }
  
  // Get organization name
  const { data: org } = await supabase
    .from('organizations')
    .select('name')
    .eq('id', invite.organizationId)
    .single()
  
  if (!user) {
    // User not logged in - show login prompt
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50 flex items-center justify-center p-4">
        <Card className="max-w-md w-full border-0 shadow-lg">
          <CardHeader>
            <CardTitle>Join {org?.name || 'Organization'}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-slate-600">
              You've been invited to join <strong>{org?.name}</strong> as a <strong>{invite.role}</strong>.
            </p>
            <p className="text-sm text-slate-500">
              Please sign in to accept this invite.
            </p>
            <Button
              onClick={() => {
                window.location.href = `/auth/login?redirect=/org/invite/${params.token}`
              }}
              className="w-full"
            >
              Sign In to Accept
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }
  
  // Check if user email matches
  if (user.email?.toLowerCase() !== invite.email) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50 flex items-center justify-center p-4">
        <Card className="max-w-md w-full border-0 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-amber-900">
              <XCircle className="h-5 w-5" />
              Email Mismatch
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-slate-600">
              This invite was sent to <strong>{invite.email}</strong>, but you're signed in as <strong>{user.email}</strong>.
            </p>
            <p className="text-sm text-slate-500 mt-2">
              Please sign in with the invited email address.
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }
  
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50 flex items-center justify-center p-4">
      <Card className="max-w-md w-full border-0 shadow-lg">
        <CardHeader>
          <CardTitle>Join {org?.name || 'Organization'}</CardTitle>
        </CardHeader>
        <CardContent>
          <AcceptInviteForm invite={invite} userId={user.id} />
        </CardContent>
      </Card>
    </div>
  )
}
