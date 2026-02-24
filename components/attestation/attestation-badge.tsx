/**
 * ATTESTATION & ENFORCEMENT LAYER - Attestation Badge Component
 * 
 * PHASE 6: UI showing formal confirmations
 */

'use client'

import { Badge } from '@/components/ui/badge'
import { Shield, CheckCircle2 } from 'lucide-react'
import { cn } from '@/lib/utils/cn'

interface AttestationBadgeProps {
  attestationId?: string
  statement?: string
  className?: string
}

export function AttestationBadge({ attestationId, statement, className }: AttestationBadgeProps) {
  if (!attestationId && !statement) {
    return null
  }

  const verifyUrl = attestationId ? `/api/verify/${attestationId}` : undefined

  return (
    <Badge
      variant="outline"
      className={cn(
        'bg-green-50 text-green-700 border-green-200 flex items-center gap-1.5',
        className
      )}
    >
      <Shield className="h-3.5 w-3.5" />
      <span className="text-xs font-medium">
        ExecutionOS has formally confirmed this outcome
      </span>
      {verifyUrl && (
        <a
          href={verifyUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-1 underline text-xs"
          onClick={(e) => e.stopPropagation()}
        >
          Verify
        </a>
      )}
    </Badge>
  )
}
