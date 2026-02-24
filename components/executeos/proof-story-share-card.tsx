'use client'

/**
 * PHASE 4: Share Action Component
 * 
 * Copy link and Share preview card for proof stories
 */

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Share2, Copy, Check, Globe, Lock } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

interface ProofStoryShareCardProps {
  storyId: string
  visibility: 'private' | 'link'
}

export function ProofStoryShareCard({ storyId, visibility }: ProofStoryShareCardProps) {
  const [copied, setCopied] = useState(false)
  const [updating, setUpdating] = useState(false)
  
  const storyUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/story/${storyId}`
  
  const handleCopyLink = async () => {
    if (visibility !== 'link') {
      // First make it link-visible
      setUpdating(true)
      try {
        const res = await fetch('/api/proof/story', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ storyId, visibility: 'link' }),
        })
        if (!res.ok) throw new Error('Failed to update visibility')
      } catch (error) {
        console.error('Failed to update visibility:', error)
        alert('Failed to make story shareable. Please try again.')
        setUpdating(false)
        return
      }
      setUpdating(false)
    }
    
    try {
      await navigator.clipboard.writeText(storyUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (error) {
      console.error('Failed to copy:', error)
    }
  }
  
  const handleShare = async () => {
    if (visibility !== 'link') {
      // First make it link-visible
      setUpdating(true)
      try {
        const res = await fetch('/api/proof/story', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ storyId, visibility: 'link' }),
        })
        if (!res.ok) throw new Error('Failed to update visibility')
      } catch (error) {
        console.error('Failed to update visibility:', error)
        alert('Failed to make story shareable. Please try again.')
        setUpdating(false)
        return
      }
      setUpdating(false)
    }
    
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Proof Story',
          text: 'Check out what ExecutionOS handled for me',
          url: storyUrl,
        })
      } catch (error) {
        // User cancelled or error, fall back to copy
        handleCopyLink()
      }
    } else {
      handleCopyLink()
    }
  }
  
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" disabled={updating}>
          {visibility === 'link' ? (
            <>
              <Globe className="h-4 w-4 mr-2" />
              Share
            </>
          ) : (
            <>
              <Lock className="h-4 w-4 mr-2" />
              Make shareable
            </>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={handleShare}>
          <Share2 className="h-4 w-4 mr-2" />
          Share link
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleCopyLink}>
          {copied ? (
            <>
              <Check className="h-4 w-4 mr-2" />
              Copied!
            </>
          ) : (
            <>
              <Copy className="h-4 w-4 mr-2" />
              Copy link
            </>
          )}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
