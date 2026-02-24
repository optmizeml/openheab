/**
 * POLICY BRAIN - Simulation Preview UI
 * 
 * PHASE 5: Shows how system would have handled past cases
 */

'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { CheckCircle2, XCircle, PlayCircle } from 'lucide-react'

interface SimulationCase {
  id: string
  actionDescription: string
  category: string
  domain: string
  riskLevel: string
  actualDecision: 'approved' | 'denied' | 'auto'
  simulatedDecision: 'auto_execute' | 'ask_user' | 'do_not_execute'
  simulatedReason: string
}

export function SimulationPreview({ userId }: { userId: string }) {
  const [simulations, setSimulations] = useState<SimulationCase[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadSimulations()
  }, [userId])

  async function loadSimulations() {
    try {
      const res = await fetch('/api/policy/simulation?limit=5')
      if (res.ok) {
        const data = await res.json()
        setSimulations(data.simulations || [])
      }
    } catch (error) {
      console.error('Failed to load simulations:', error)
    } finally {
      setLoading(false)
    }
  }

  function getDecisionIcon(decision: string) {
    switch (decision) {
      case 'auto_execute':
      case 'approved':
      case 'auto':
        return <CheckCircle2 className="h-4 w-4 text-green-600" />
      case 'do_not_execute':
      case 'denied':
        return <XCircle className="h-4 w-4 text-red-600" />
      default:
        return <PlayCircle className="h-4 w-4 text-blue-600" />
    }
  }

  function getDecisionLabel(decision: string): string {
    switch (decision) {
      case 'auto_execute':
        return 'Would handle automatically'
      case 'ask_user':
        return 'Would ask first'
      case 'do_not_execute':
        return 'Would not handle'
      case 'approved':
        return 'You approved'
      case 'denied':
        return 'You denied'
      case 'auto':
        return 'Handled automatically'
      default:
        return decision
    }
  }

  if (loading) {
    return <Card><CardContent className="p-4">Loading simulation...</CardContent></Card>
  }

  if (simulations.length === 0) {
    return (
      <Card>
        <CardContent className="p-4 text-center text-slate-500">
          No past cases to simulate. After you use ExecutionOS, we'll show how your policy would have handled them.
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>How Your Policy Would Handle Past Cases</CardTitle>
        <p className="text-sm text-slate-500">
          See how your current policy would have decided on recent actions
        </p>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {simulations.map((sim) => (
            <div
              key={sim.id}
              className="flex items-start gap-4 p-4 border rounded-lg"
            >
              <div className="mt-1">{getDecisionIcon(sim.simulatedDecision)}</div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <p className="font-medium text-slate-900">{sim.actionDescription}</p>
                  <Badge variant="outline" className="text-xs">
                    {sim.category}
                  </Badge>
                </div>
                <div className="flex items-center gap-4 text-sm text-slate-600 mb-1">
                  <span>Actual: {getDecisionLabel(sim.actualDecision)}</span>
                  <span>•</span>
                  <span>Policy: {getDecisionLabel(sim.simulatedDecision)}</span>
                </div>
                <p className="text-xs text-slate-500">{sim.simulatedReason}</p>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
