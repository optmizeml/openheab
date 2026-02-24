'use client'

/**
 * PHASE 2: Incident Page Client Component
 * 
 * Handles sharing functionality
 */

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Share2, Copy, Check } from 'lucide-react'
import { trackIncidentShareFromClient } from '@/lib/distribution/track-incident-share-client'

interface IncidentPageClientProps {
  incident: {
    id: string
    publicToken: string
    generalizedDescription: string
  }
  sharingOptions: Array<{
    type: 'email' | 'receipt' | 'support'
    label: string
    text: string
  }>
}

export function IncidentPageClient({ incident, sharingOptions }: IncidentPageClientProps) {
  const [copied, setCopied] = useState<string | null>(null)
  const [selectedType, setSelectedType] = useState<'email' | 'receipt' | 'support' | null>(null)

  const handleCopy = async (text: string, type: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(type)
      setTimeout(() => setCopied(null), 2000)
      
      // Track share
      await trackIncidentShareFromClient(incident.publicToken)
    } catch (error) {
      console.error('Failed to copy:', error)
    }
  }

  const handleShare = async () => {
    const url = `${window.location.origin}/prevented/${incident.publicToken}`
    
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Issue Prevented',
          text: incident.generalizedDescription,
          url,
        })
        await trackIncidentShareFromClient(incident.publicToken)
      } catch (error) {
        // User cancelled or error
      }
    } else {
      // Fallback to copy
      await handleCopy(url, 'link')
    }
  }

  return (
    <div className="space-y-4">
      {/* Share button */}
      <Button
        onClick={handleShare}
        className="w-full bg-blue-600 hover:bg-blue-700 text-white"
      >
        <Share2 className="h-4 w-4 mr-2" />
        Share this outcome
      </Button>
      
      {/* Contextual sharing options */}
      <div className="space-y-2">
        <p className="text-sm font-medium text-slate-700 mb-2">Or copy contextual text:</p>
        {sharingOptions.map((option) => (
          <div key={option.type} className="space-y-2">
            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
              <div className="flex-1">
                <p className="text-sm font-medium text-slate-900">{option.label}</p>
                <p className="text-xs text-slate-600 mt-1 line-clamp-2">{option.text}</p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleCopy(option.text, option.type)}
                className="ml-3"
              >
                {copied === option.type ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
