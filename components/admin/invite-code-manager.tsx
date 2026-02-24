'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { AppShell } from '@/components/app/app-shell'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import {
  Copy,
  Check,
  Plus,
  Users,
  Calendar,
  Loader2,
} from 'lucide-react'
import type { User } from '@supabase/supabase-js'

interface InviteCode {
  id: string
  code: string
  created_by: string | null
  used_by: string | null
  used_at: string | null
  max_uses: number
  current_uses: number
  created_at: string
  expires_at: string | null
}

interface InviteCodeManagerProps {
  user: User
  inviteCodes: InviteCode[]
}

export function InviteCodeManager({ user, inviteCodes: initialInviteCodes }: InviteCodeManagerProps) {
  const router = useRouter()
  const supabase = createClient()
  const [inviteCodes, setInviteCodes] = useState(initialInviteCodes)
  const [generating, setGenerating] = useState(false)
  const [maxUses, setMaxUses] = useState(1)
  const [expiresDays, setExpiresDays] = useState(30)
  const [copiedCode, setCopiedCode] = useState<string | null>(null)

  const generateInviteCode = async () => {
    setGenerating(true)
    try {
      // Generate random code (8 characters, alphanumeric)
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // Exclude confusing chars
      const code = Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')

      const expiresAt = expiresDays > 0
        ? new Date(Date.now() + expiresDays * 24 * 60 * 60 * 1000).toISOString()
        : null

      const { data, error } = await supabase
        .from('beta_invite_codes')
        .insert({
          code,
          created_by: user.id,
          max_uses: maxUses,
          current_uses: 0,
          expires_at: expiresAt,
        })
        .select()
        .single()

      if (error) throw error

      setInviteCodes([data, ...inviteCodes])
      router.refresh()
    } catch (err: any) {
      alert(`Error: ${err.message || err}`)
    } finally {
      setGenerating(false)
    }
  }

  const copyToClipboard = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code)
      setCopiedCode(code)
      setTimeout(() => setCopiedCode(null), 2000)
    } catch (err) {
      alert('Failed to copy to clipboard')
    }
  }

  const isExpired = (code: InviteCode) => {
    if (!code.expires_at) return false
    return new Date(code.expires_at) < new Date()
  }

  const isFullyUsed = (code: InviteCode) => {
    return code.current_uses >= code.max_uses
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Invite Codes</h1>
          <p className="text-muted-foreground mt-1">Generate and manage beta invite codes</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Generate New Invite Code</CardTitle>
            <CardDescription>Create a new invite code for beta access</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="maxUses">Max Uses</Label>
                <Input
                  id="maxUses"
                  type="number"
                  min="1"
                  value={maxUses}
                  onChange={(e) => setMaxUses(parseInt(e.target.value) || 1)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="expiresDays">Expires In (days)</Label>
                <Input
                  id="expiresDays"
                  type="number"
                  min="0"
                  value={expiresDays}
                  onChange={(e) => setExpiresDays(parseInt(e.target.value) || 0)}
                  placeholder="0 = never expires"
                />
              </div>
            </div>
            <Button
              onClick={generateInviteCode}
              disabled={generating}
              className="w-full sm:w-auto"
            >
              {generating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <Plus className="mr-2 h-4 w-4" />
                  Generate Invite Code
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>All Invite Codes</CardTitle>
            <CardDescription>{inviteCodes.length} total invite code{inviteCodes.length !== 1 ? 's' : ''}</CardDescription>
          </CardHeader>
          <CardContent>
            {inviteCodes.length === 0 ? (
              <div className="text-center py-12">
                <Users className="h-12 w-12 mx-auto mb-4 text-muted-foreground opacity-50" />
                <p className="text-muted-foreground">No invite codes yet</p>
                <p className="text-sm text-muted-foreground mt-1">Generate one above to get started</p>
              </div>
            ) : (
              <div className="space-y-4">
                {inviteCodes.map((code) => {
                  const expired = isExpired(code)
                  const fullyUsed = isFullyUsed(code)
                  const isActive = !expired && !fullyUsed

                  return (
                    <div key={code.id} className="p-4 rounded-lg border">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 space-y-2">
                          <div className="flex items-center gap-3 flex-wrap">
                            <code className="px-3 py-1.5 rounded-md bg-muted font-mono text-sm font-semibold">
                              {code.code}
                            </code>
                            {isActive ? (
                              <Badge variant="success">Active</Badge>
                            ) : expired ? (
                              <Badge variant="destructive">Expired</Badge>
                            ) : fullyUsed ? (
                              <Badge variant="secondary">Fully Used</Badge>
                            ) : null}
                          </div>

                          <div className="flex items-center gap-4 text-sm text-muted-foreground">
                            <div className="flex items-center gap-1.5">
                              <Users className="h-4 w-4" />
                              {code.current_uses} / {code.max_uses} uses
                            </div>
                            {code.expires_at && (
                              <div className="flex items-center gap-1.5">
                                <Calendar className="h-4 w-4" />
                                {expired ? 'Expired' : `Expires ${new Date(code.expires_at).toLocaleDateString()}`}
                              </div>
                            )}
                            <div className="flex items-center gap-1.5">
                              <Calendar className="h-4 w-4" />
                              Created {new Date(code.created_at).toLocaleDateString()}
                            </div>
                          </div>
                        </div>

                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => copyToClipboard(code.code)}
                          className="shrink-0"
                        >
                          {copiedCode === code.code ? (
                            <>
                              <Check className="h-4 w-4 mr-2" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-4 w-4 mr-2" />
                              Copy
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  )
}
