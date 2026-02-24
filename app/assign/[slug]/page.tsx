'use client'

/**
 * Delegation Link v2 — Public intake for non-users.
 * Assign a responsibility to someone's system. Serious tone. Receipt-style.
 */

import { useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export default function DelegationIntakePage() {
  const params = useParams()
  const slug = params.slug as string
  const [text, setText] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [context, setContext] = useState('')
  const [status, setStatus] = useState<'idle' | 'submitting' | 'done' | 'error'>('idle')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    setStatus('submitting')
    try {
      const res = await fetch('/api/delegation/intake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug,
          responsibility_text: text.trim(),
          requester_name: name.trim() || undefined,
          requester_email: email.trim() || undefined,
          context: context.trim() || undefined,
        }),
      })
      if (!res.ok) throw new Error(await res.text())
      setStatus('done')
      setText('')
    } catch {
      setStatus('error')
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-xl">Assign a responsibility</CardTitle>
          <p className="text-sm text-slate-600">
            Submit a responsibility for this system to handle. The owner will be notified.
          </p>
        </CardHeader>
        <CardContent>
          {status === 'done' ? (
            <p className="text-slate-700">Submitted. The owner will review and handle it.</p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label htmlFor="responsibility">What do you want handled?</Label>
                <Textarea
                  id="responsibility"
                  placeholder="e.g. Reply to John about the meeting"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  className="mt-2"
                  rows={3}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label htmlFor="name" className="text-xs">Name (optional)</Label>
                  <Input id="name" value={name} onChange={(e) => setName(e.target.value)} className="mt-1" placeholder="Your name" />
                </div>
                <div>
                  <Label htmlFor="email" className="text-xs">Email (optional)</Label>
                  <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1" placeholder="you@example.com" />
                </div>
              </div>
              <div>
                <Label htmlFor="context" className="text-xs">Context (optional)</Label>
                <Input id="context" value={context} onChange={(e) => setContext(e.target.value)} className="mt-1" placeholder="Brief context" />
              </div>
              {status === 'error' && (
                <p className="text-sm text-red-600">Could not submit. The link may be invalid.</p>
              )}
              <Button type="submit" disabled={status === 'submitting' || !text.trim()}>
                {status === 'submitting' ? 'Submitting...' : 'Submit'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
      <footer className="mt-8 text-center">
        <Link href="/onboarding/simple" className="text-xs text-slate-500 hover:text-slate-700">
          Powered by ExecuteOS
        </Link>
      </footer>
    </div>
  )
}
