/**
 * Share Artifact Modal
 * Artifact picker (Receipt / Brief / Before-After), preview, Copy link / Share.
 * Secondary action — never primary. Adult, minimal.
 */

'use client'

import React, { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Copy, Share2, Loader2, CheckCircle2 } from 'lucide-react'

type ArtifactType = 'receipt' | 'brief' | 'before_after'

interface ShareArtifactModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  runId: string
  goalId?: string
  goalTitle?: string
  /** Receipt payload: headline, what_happened, proof_summary, next_step */
  receiptPayload?: { headline?: string; what_happened?: string[]; proof_summary?: string; next_step?: string }
  /** Brief content (POS Brief shareable) */
  briefContent?: string
  /** Before/After: input_summary, output_preview */
  beforeAfterPayload?: { input_summary?: string; output_preview?: string }
}

export function ShareArtifactModal({
  open,
  onOpenChange,
  runId,
  goalId,
  goalTitle,
  receiptPayload,
  briefContent,
  beforeAfterPayload,
}: ShareArtifactModalProps) {
  const [selected, setSelected] = useState<ArtifactType>('receipt')
  const [loading, setLoading] = useState(false)
  const [publicUrl, setPublicUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const buildPayload = (): Record<string, unknown> => {
    if (selected === 'receipt') {
      return {
        headline: receiptPayload?.headline || 'Handled.',
        what_happened: receiptPayload?.what_happened || [],
        proof_summary: receiptPayload?.proof_summary || '',
        next_step: receiptPayload?.next_step || "You're all set.",
      }
    }
    if (selected === 'brief') {
      return { content: briefContent || '' }
    }
    return {
      input_summary: beforeAfterPayload?.input_summary || '',
      output_preview: beforeAfterPayload?.output_preview || '',
    }
  }

  const handleCreate = async (e?: React.MouseEvent) => {
    e?.preventDefault()
    e?.stopPropagation()
    if (loading) return
    setLoading(true)
    setPublicUrl(null)
    setError(null)
    try {
      const res = await fetch('/api/artifacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: selected,
          payload: buildPayload(),
        }),
      })
      if (!res.ok) {
        setError("I couldn't create a link. Please try again.")
        return
      }
      const { public_url } = await res.json()
      setPublicUrl(public_url)
    } catch {
      setError("I couldn't create a link. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  const handleCopy = async (e?: React.MouseEvent) => {
    e?.preventDefault()
    e?.stopPropagation()
    if (!publicUrl) return
    await navigator.clipboard.writeText(publicUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleShare = async (e?: React.MouseEvent) => {
    e?.preventDefault()
    e?.stopPropagation()
    if (!publicUrl) return
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'ExecuteOS responsibility record',
          text: goalTitle || 'Handled.',
          url: publicUrl,
        })
      } catch {
        handleCopy()
      }
    } else {
      handleCopy()
    }
  }

  const types: { id: ArtifactType; label: string }[] = [
    { id: 'receipt', label: 'Receipt' },
    { id: 'brief', label: 'Operating Brief' },
    { id: 'before_after', label: 'Before/After' },
  ]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Share</DialogTitle>
          <DialogDescription>Choose artifact type. Link is public and redacted.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex gap-2">
            {types.map((t) => (
              <Button
                key={t.id}
                type="button"
                variant={selected === t.id ? 'default' : 'outline'}
                size="sm"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setSelected(t.id) }}
              >
                {t.label}
              </Button>
            ))}
          </div>
          {error && (
            <p className="text-sm text-red-600">{error}</p>
          )}
          {!publicUrl ? (
            <Button type="button" onClick={handleCreate} disabled={loading} className="w-full">
              {loading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Creating...</> : 'Create link'}
            </Button>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-slate-500 break-all">{publicUrl}</p>
              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" onClick={handleCopy} className="flex-1">
                  {copied ? <><CheckCircle2 className="h-4 w-4 mr-2" /> Copied</> : <><Copy className="h-4 w-4 mr-2" /> Copy link</>}
                </Button>
                <Button type="button" size="sm" onClick={handleShare} className="flex-1">
                  <Share2 className="h-4 w-4 mr-2" />
                  Share
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
