'use client'

/**
 * PART 5: Permanent Trust Indicators
 * 
 * Connection health
 * Last checked time
 * Confirmation method
 * Proof available
 */

import { Badge } from '@/components/ui/badge'
import { CheckCircle2, Clock, Shield, Eye } from 'lucide-react'

interface TrustIndicatorsProps {
  connectionHealth: 'healthy' | 'degraded' | 'offline'
  lastCheckedAt?: string
  confirmationMethod?: string
  hasProof: boolean
}

export function TrustIndicators({
  connectionHealth,
  lastCheckedAt,
  confirmationMethod,
  hasProof,
}: TrustIndicatorsProps) {
  return (
    <div className="flex items-center gap-4 flex-wrap text-xs">
      {/* Connection Health */}
      <div className="flex items-center gap-1.5">
        {connectionHealth === 'healthy' ? (
          <>
            <CheckCircle2 className="h-3 w-3 text-emerald-600" />
            <span className="text-slate-600">Connection healthy</span>
          </>
        ) : connectionHealth === 'degraded' ? (
          <>
            <Clock className="h-3 w-3 text-amber-600" />
            <span className="text-slate-600">Connection slow</span>
          </>
        ) : (
          <>
            <Eye className="h-3 w-3 text-red-600" />
            <span className="text-slate-600">Connection offline</span>
          </>
        )}
      </div>

      {/* Last Checked */}
      {lastCheckedAt && (
        <div className="flex items-center gap-1.5">
          <Clock className="h-3 w-3 text-slate-400" />
          <span className="text-slate-600">
            Last checked {new Date(lastCheckedAt).toLocaleString()}
          </span>
        </div>
      )}

      {/* Confirmation Method */}
      {confirmationMethod && (
        <Badge variant="outline" className="text-xs bg-blue-50 text-blue-700 border-blue-200">
          {confirmationMethod}
        </Badge>
      )}

      {/* Proof Available */}
      {hasProof && (
        <div className="flex items-center gap-1.5">
          <Shield className="h-3 w-3 text-emerald-600" />
          <span className="text-emerald-700 font-medium">Proof available</span>
        </div>
      )}
    </div>
  )
}
