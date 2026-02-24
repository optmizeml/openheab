/**
 * COLLECTIVE INTELLIGENCE ENGINE - Early Warning Card
 * 
 * PHASE 7: User experience without comparisons
 */

'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { AlertTriangle, CheckCircle2, Clock } from 'lucide-react'
import type { EarlyWarning } from '@/lib/collective/early-warning'

interface EarlyWarningCardProps {
  warning: EarlyWarning
  onPrepare: () => void
}

export function EarlyWarningCard({ warning, onPrepare }: EarlyWarningCardProps) {
  const daysUntil = Math.ceil(
    (warning.expectedTime.getTime() - Date.now()) / (1000 * 60 * 60 * 24)
  )

  return (
    <Card className="border-yellow-200 bg-yellow-50">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-yellow-600" />
          We prepared for a situation that commonly causes interruptions
        </CardTitle>
        <CardDescription>
          {warning.recommendedPreparation}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-sm">
            <Clock className="h-4 w-4 text-muted-foreground" />
            <span>
              Expected in {daysUntil === 0 ? 'today' : `${daysUntil} day${daysUntil === 1 ? '' : 's'}`}
            </span>
            <Badge variant="outline" className="ml-auto">
              {Math.round(warning.likelihood * 100)}% likely
            </Badge>
          </div>

          {warning.status === 'active' && (
            <Button onClick={onPrepare} className="w-full">
              Prepare Now
            </Button>
          )}

          {warning.status === 'prepared' && (
            <div className="flex items-center gap-2 text-sm text-green-600">
              <CheckCircle2 className="h-4 w-4" />
              <span>Prepared - you're protected</span>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
