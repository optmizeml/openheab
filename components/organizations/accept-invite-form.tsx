'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { CheckCircle2, Loader2 } from 'lucide-react'
import { useRouter } from 'next/navigation'

interface AcceptInviteFormProps {
  invite: {
    id: string
    organizationId: string
    email: string
    role: string
    token: string
  }
  userId: string
}

export function AcceptInviteForm({ invite, userId }: AcceptInviteFormProps) {
  const [loading, setLoading] = useState(false)
  const [accepted, setAccepted] = useState(false)
  const router = useRouter()
  
  const handleAccept = async () => {
    setLoading(true)
    
    try {
      const res = await fetch('/api/organizations/accept-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: invite.token }),
      })
      
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'Failed to accept invite')
      }
      
      setAccepted(true)
      
      // Redirect to organization after 2 seconds
      setTimeout(() => {
        router.push(`/org/${invite.organizationId}`)
      }, 2000)
    } catch (error: any) {
      alert(error.message || 'Failed to accept invite')
      setLoading(false)
    }
  }
  
  if (accepted) {
    return (
      <div className="text-center space-y-4">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-emerald-100 mb-4">
          <CheckCircle2 className="h-8 w-8 text-emerald-600" />
        </div>
        <h2 className="text-xl font-bold text-slate-900">
          You've joined the workspace!
        </h2>
        <p className="text-slate-600">
          Redirecting...
        </p>
      </div>
    )
  }
  
  return (
    <div className="space-y-4">
      <div>
        <p className="text-slate-600 mb-2">
          You've been invited to join as a <strong>{invite.role}</strong>.
        </p>
        <p className="text-sm text-slate-500">
          You'll be able to view and manage shared responsibilities.
        </p>
      </div>
      
      <Button
        onClick={handleAccept}
        disabled={loading}
        className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Accepting...
          </>
        ) : (
          'Accept Invite'
        )}
      </Button>
    </div>
  )
}
