'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { validateEnv } from '@/lib/env'
import { checkSignupAllowed } from '@/lib/executeos/beta-mode'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Sparkles, AlertCircle } from 'lucide-react'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [isSignUp, setIsSignUp] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [envError, setEnvError] = useState<string | null>(null)
  const router = useRouter()
  
  // Check if beta invite mode is enabled
  const betaInviteOnly = process.env.NEXT_PUBLIC_BETA_INVITE_ONLY === 'true'

  useEffect(() => {
    // Check env on mount - show helpful error if missing
    try {
      const envCheck = validateEnv()
      if (!envCheck.valid) {
        const criticalMissing = envCheck.missing?.filter(key => 
          ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'].includes(key)
        )
        if (criticalMissing && criticalMissing.length > 0) {
          setEnvError(`Missing required environment variables: ${criticalMissing.join(', ')}. Please see /setup for configuration help.`)
        }
      }
    } catch (err) {
      // If validation fails, don't show error (might be expected in some cases)
      console.error('Env validation error:', err)
    }
  }, [])

  const supabase = createClient()

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      if (isSignUp) {
        // Check closed beta allowlist first
        const signupCheck = checkSignupAllowed(email)
        if (!signupCheck.allowed) {
          setError(signupCheck.reason || 'Signup not allowed')
          setLoading(false)
          return
        }

        // Validate invite code if beta invite mode is enabled
        if (betaInviteOnly && !inviteCode.trim()) {
          setError('Invite code required for beta signup')
          setLoading(false)
          return
        }

        // First validate invite code exists and is valid (before signup)
        if (betaInviteOnly) {
          const { data: inviteData, error: inviteError } = await supabase
            .from('beta_invite_codes')
            .select('*')
            .eq('code', inviteCode.trim().toUpperCase())
            .single()

          if (inviteError || !inviteData) {
            setError('Invalid invite code')
            setLoading(false)
            return
          }

          // Check if code is expired or max uses reached
          if (inviteData.expires_at && new Date(inviteData.expires_at) < new Date()) {
            setError('Invite code has expired')
            setLoading(false)
            return
          }

          if (inviteData.current_uses >= inviteData.max_uses) {
            setError('Invite code has reached maximum uses')
            setLoading(false)
            return
          }
        }

        const { data: signUpData, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: {
              invite_code: betaInviteOnly ? inviteCode.trim().toUpperCase() : null,
            },
          },
        })

        if (error) throw error

        // Mark invite code as used AFTER successful signup (atomic, race condition safe)
        if (betaInviteOnly && signUpData.user && inviteCode) {
          const { error: useError } = await supabase.rpc('use_invite_code', {
            p_code: inviteCode.trim().toUpperCase(),
            p_user_id: signUpData.user.id,
          })

          if (useError) {
            // Log error but don't block signup (code was validated above)
            console.error('Failed to mark invite code as used:', useError)
          }
        }

        alert('Check your email for confirmation link')
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        })
        if (error) throw error
        router.push('/')
      }
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background to-muted p-4">
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader className="space-y-1 text-center">
          <div className="flex justify-center mb-2">
            <div className="rounded-full bg-primary/10 p-3">
              <Sparkles className="h-6 w-6 text-primary" />
            </div>
          </div>
          <CardTitle className="text-2xl font-bold">Autopilot</CardTitle>
          <CardDescription>
            {isSignUp 
              ? 'Create your account to get started' 
              : 'Sign in to your personal assistant'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={handleAuth}>
            {envError && (
              <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4">
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-5 w-5 text-yellow-600 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-yellow-800">Setup Required</p>
                    <p className="text-xs text-yellow-700 mt-1">{envError}</p>
                    <a 
                      href="/setup" 
                      className="text-xs text-yellow-900 underline mt-2 inline-block"
                    >
                      Go to Setup Page →
                    </a>
                  </div>
                </div>
              </div>
            )}
            {error && !envError && (
              <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4">
                <p className="text-sm text-destructive">{error}</p>
              </div>
            )}
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  disabled={loading}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  disabled={loading}
                />
              </div>
              {isSignUp && betaInviteOnly && (
                <div className="space-y-2">
                  <Label htmlFor="inviteCode">
                    Invite Code <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="inviteCode"
                    type="text"
                    required
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    placeholder="Enter your beta invite code"
                    disabled={loading}
                  />
                  <p className="text-xs text-muted-foreground">
                    Beta access requires an invite code
                  </p>
                </div>
              )}
            </div>
            <Button
              type="submit"
              className="w-full"
              disabled={loading}
            >
              {loading ? 'Loading...' : isSignUp ? 'Create Account' : 'Sign In'}
            </Button>
            <div className="text-center">
              <Button
                type="button"
                variant="ghost"
                className="text-sm"
                onClick={() => setIsSignUp(!isSignUp)}
              >
                {isSignUp ? 'Already have an account? Sign in' : "Don't have an account? Sign up"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
