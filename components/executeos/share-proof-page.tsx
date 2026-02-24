/**
 * Share Proof Page Component
 * 
 * Public shareable proof page showing:
 * - What was done
 * - Proof bundles
 * - Next steps
 * - Time saved
 * - Share buttons
 * - Referral link
 */

'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { 
  CheckCircle2, 
  Link as LinkIcon, 
  Share2, 
  Download, 
  Clock, 
  ArrowRight,
  ExternalLink,
} from 'lucide-react'
import { ProofBundle } from '@/lib/executeos/proofs/bundles'
import { useState, useMemo } from 'react'
import { normalizeProofBundle } from '@/lib/executeos/proof/normalize'

/** Proof anchor from receipt bundle (browser/native proof) */
export interface ProofAnchorItem {
  type: string
  value: string
  timestamp?: string
  description?: string
}

interface ShareProofPageProps {
  page: {
    id: string
    title: string
    description?: string
    outcome?: string
    time_saved?: number
    actions_completed?: number
    view_count?: number
    share_count?: number
    created_at: string
  }
  proofs: ProofBundle[]
  run: any
  goal: any
  slug: string
  /** Receipt proof bundle (e.g. from execution checkpoints) with proofAnchors for browser proof. Use normalizeProofBundle when source may be variant. */
  proofBundle?: { proofAnchors?: ProofAnchorItem[] } | null
}

export function ShareProofPage({
  page,
  proofs,
  run,
  goal,
  slug,
  proofBundle: proofBundleRaw,
}: ShareProofPageProps) {
  const proofBundle = useMemo(() => {
    const normalized = normalizeProofBundle(proofBundleRaw)
    return normalized.proofAnchors.length > 0 ? { proofAnchors: normalized.proofAnchors } : proofBundleRaw
  }, [proofBundleRaw])
  const [copied, setCopied] = useState(false)
  const [sharing, setSharing] = useState(false)

  const shareUrl = typeof window !== 'undefined' 
    ? `${window.location.origin}/r/${slug}/share`
    : ''

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: page.title,
          text: `Responsibility Record: ${page.title}`,
          url: shareUrl,
        })
        setSharing(true)
        setTimeout(() => setSharing(false), 2000)
      } catch (error) {
        // User cancelled or error
      }
    } else {
      // Fallback: copy to clipboard
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  const handleDownload = async (format: 'markdown' | 'json') => {
    const response = await fetch(`/api/proof/export?runId=${run?.id}&format=${format}`)
    const blob = await response.blob()
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `proof-bundle-${run?.id || 'proof'}.${format === 'markdown' ? 'md' : 'json'}`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    window.URL.revokeObjectURL(url)
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white dark:from-gray-900 dark:to-gray-800">
      <div className="container mx-auto px-4 py-12 max-w-4xl">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold mb-2">{page.title}</h1>
          {page.description && (
            <p className="text-lg text-muted-foreground">{page.description}</p>
          )}
          <div className="flex items-center justify-center gap-4 mt-4">
            <Badge variant="outline" className="flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3" />
              Completed
            </Badge>
            {page.actions_completed && (
              <Badge variant="outline" className="flex items-center gap-1">
                {page.actions_completed} actions
              </Badge>
            )}
            {page.time_saved && (
              <Badge variant="outline" className="flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {page.time_saved} min saved
              </Badge>
            )}
          </div>
        </div>

        {/* Share Actions */}
        <div className="flex gap-2 justify-center mb-8">
          <Button onClick={handleShare} variant="default" size="lg">
            <Share2 className="h-4 w-4 mr-2" />
            {copied ? 'Copied!' : sharing ? 'Sharing...' : 'Share'}
          </Button>
          <Button 
            onClick={() => handleDownload('markdown')} 
            variant="outline" 
            size="lg"
          >
            <Download className="h-4 w-4 mr-2" />
            Export MD
          </Button>
          <Button 
            onClick={() => handleDownload('json')} 
            variant="outline" 
            size="lg"
          >
            <Download className="h-4 w-4 mr-2" />
            Export JSON
          </Button>
        </div>

        {/* What Was Done */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-green-600" />
              What Was Done
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {proofs.map((proof, idx) => (
                <div key={proof.id || idx} className="border-l-4 border-primary pl-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-semibold">{proof.action}</h3>
                      <p className="text-sm text-muted-foreground">{proof.provider}</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {new Date(proof.proof.timestamp).toLocaleString()}
                      </p>
                    </div>
                    <Badge variant="outline">{proof.provider}</Badge>
                  </div>
                </div>
              ))}
              {proofs.length === 0 && (
                <p className="text-muted-foreground">No proofs available</p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Proof Section: proofAnchors (browser/side-effect) + legacy proofs */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <LinkIcon className="h-5 w-5" />
              Proof
            </CardTitle>
            <CardDescription>Verifiable proof of execution</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {proofBundle?.proofAnchors && proofBundle.proofAnchors.length > 0 && (
                <div className="space-y-3">
                  <h4 className="font-semibold text-sm text-muted-foreground">Execution proof</h4>
                  {proofBundle.proofAnchors.map((anchor, idx) => (
                    <div key={idx} className="border rounded-lg p-3">
                      {anchor.type === 'screenshot' && (
                        <div>
                          <span className="text-xs text-muted-foreground block mb-1">Screenshot</span>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={anchor.value.startsWith('data:') ? anchor.value : `data:image/png;base64,${anchor.value}`}
                            alt="Proof screenshot"
                            className="max-w-full max-h-48 object-contain rounded border cursor-pointer hover:opacity-90"
                            onClick={() => window.open(anchor.value.startsWith('data:') ? anchor.value : `data:image/png;base64,${anchor.value}`, '_blank')}
                          />
                          <button
                            type="button"
                            className="text-xs text-primary mt-1 hover:underline"
                            onClick={() => window.open(anchor.value.startsWith('data:') ? anchor.value : `data:image/png;base64,${anchor.value}`, '_blank')}
                          >
                            Open full
                          </button>
                        </div>
                      )}
                      {anchor.type === 'url' && (
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs text-muted-foreground">Final URL:</span>
                          <a
                            href={anchor.value}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm text-primary hover:underline flex items-center gap-1"
                          >
                            {anchor.value}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      )}
                      {(anchor.type === 'dom' || anchor.type === 'dom_snapshot') && (
                        <div>
                          <span className="text-xs text-muted-foreground">DOM captured</span>
                          {anchor.timestamp && (
                            <span className="text-xs text-muted-foreground ml-2">{new Date(anchor.timestamp).toLocaleString()}</span>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {proofs.map((proof, idx) => (
                <div key={proof.id || idx} className="border rounded-lg p-4">
                  <h4 className="font-semibold mb-2">{proof.action}</h4>
                  {proof.proof.id && (
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-sm text-muted-foreground">ID:</span>
                      <code className="text-sm bg-muted px-2 py-1 rounded">{proof.proof.id}</code>
                    </div>
                  )}
                  {proof.proof.link && (
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-sm text-muted-foreground">Link:</span>
                      <a 
                        href={proof.proof.link} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="text-sm text-primary hover:underline flex items-center gap-1"
                      >
                        {proof.proof.link}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}
                  {proof.proof.screenshot && (
                    <div className="mt-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`data:image/png;base64,${proof.proof.screenshot}`}
                        alt="Proof screenshot"
                        className="max-w-full rounded border"
                      />
                    </div>
                  )}
                </div>
              ))}
              {(!proofBundle?.proofAnchors?.length) && proofs.length === 0 && (
                <p className="text-muted-foreground">No proofs available</p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Next Steps */}
        {goal && (
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ArrowRight className="h-5 w-5" />
                Next Steps
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="list-disc list-inside space-y-2">
                <li>Review results</li>
                <li>Follow up as needed</li>
                <li>Continue with next actions</li>
              </ul>
            </CardContent>
          </Card>
        )}

        {/* Time Saved */}
        {page.time_saved && (
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-5 w-5" />
                Time Saved
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{page.time_saved} minutes</p>
              <p className="text-sm text-muted-foreground mt-1">
                Estimated time saved by automating this task
              </p>
            </CardContent>
          </Card>
        )}

        {/* CTA */}
        <Card className="border-primary bg-primary/5">
          <CardContent className="pt-6">
            <div className="text-center">
              <h3 className="text-xl font-semibold mb-2">Want to automate your tasks too?</h3>
              <p className="text-muted-foreground mb-4">
                ExecuteOS handles your digital tasks so you don't have to.
              </p>
              <Button asChild size="lg">
                <a href="/">Try ExecuteOS Free</a>
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Watermark */}
        <div className="text-center mt-8 text-sm text-muted-foreground">
          Powered by ExecuteOS • {page.view_count || 0} views
        </div>
      </div>
    </div>
  )
}
