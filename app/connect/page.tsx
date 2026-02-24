'use client'

/**
 * Identity onboarding: explain why identity is needed, allow selecting default, mark complete.
 * Shown when user attempts a non-starter goal with zero connected identities.
 */

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Sparkles, Link2, CheckCircle2 } from 'lucide-react'

interface Identity {
  id: string
  label: string
  isDefault: boolean
  createdAt: string
}

export default function ConnectPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [identities, setIdentities] = useState<Identity[]>([])
  const [loading, setLoading] = useState(true)
  const [settingDefault, setSettingDefault] = useState<string | null>(null)

  const from = searchParams.get('from') || 'app'
  const returnTo = from === 'onboarding' ? '/onboarding/simple' : '/app'

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(({ data: { user } }: { data: { user: unknown } }) => {
      if (!user) router.push('/auth/login')
    })
  }, [router])

  useEffect(() => {
    let cancelled = false
    async function fetchIdentities() {
      try {
        const res = await fetch('/api/user/identities')
        const data = await res.json()
        if (!cancelled && data.identities) setIdentities(data.identities)
      } catch {
        if (!cancelled) setIdentities([])
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    fetchIdentities()
    return () => { cancelled = true }
  }, [])

  const setDefault = async (identityId: string) => {
    setSettingDefault(identityId)
    try {
      const res = await fetch('/api/user/identities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identityId }),
      })
      if (res.ok) {
        setIdentities((prev) =>
          prev.map((i) => ({ ...i, isDefault: i.id === identityId }))
        )
      }
    } finally {
      setSettingDefault(null)
    }
  }

  const handleContinue = () => {
    router.push(returnTo)
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <p className="text-slate-600">Loading...</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/20 to-indigo-50/30 flex items-center justify-center px-4">
      <Card className="max-w-md w-full shadow-lg">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Sparkles className="h-6 w-6 text-indigo-600" />
            <CardTitle>Connect an account</CardTitle>
          </div>
          <CardDescription>
            To run real-world actions (send email, create calendar events, use Slack, etc.), the agent needs to act as you in one place. Connect at least one account so we know which identity to use.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {identities.length === 0 ? (
            <>
              <p className="text-sm text-slate-600">
                You don&apos;t have a connected account yet. Connect your first account (e.g. Google or Slack) to continue.
              </p>
              <Button
                className="w-full"
                onClick={() => router.push('/connectors')}
              >
                <Link2 className="h-4 w-4 mr-2" />
                Open Connectors to connect an account
              </Button>
              <p className="text-xs text-slate-500">
                After connecting, return here or go to the app to run your goal.
              </p>
            </>
          ) : (
            <>
              <p className="text-sm text-slate-600">
                Select which identity to use by default, then continue.
              </p>
              <ul className="space-y-2">
                {identities.map((id) => (
                  <li
                    key={id.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                  >
                    <span className="font-medium text-slate-900">{id.label}</span>
                    {id.isDefault ? (
                      <span className="flex items-center gap-1 text-xs text-green-600">
                        <CheckCircle2 className="h-4 w-4" /> Default
                      </span>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={settingDefault !== null}
                        onClick={() => setDefault(id.id)}
                      >
                        {settingDefault === id.id ? 'Setting...' : 'Set default'}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
              <Button className="w-full" onClick={handleContinue}>
                Continue to {from === 'onboarding' ? 'onboarding' : 'app'}
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
