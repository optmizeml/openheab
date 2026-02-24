'use client'

/**
 * Human test mode: simulate NEEDS_YOU and ERROR states so UX can be tested without breaking connectors.
 * Simulates: no identity, captcha, approval, selector failure, browser unpaired.
 */

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { resetFirstRunCompleted } from '@/components/executeos/agent-expectation-banner'
import { getHumanExplanation } from '@/lib/executeos/human-state-explanations'
import { buildRecoveryPlan } from '@/lib/executeos/recovery-builder'

type SimState = 'none' | 'no_identity' | 'captcha' | 'approval' | 'selector_failure' | 'browser_unpaired'

export default function HumanTestPage() {
  const router = useRouter()
  const [sim, setSim] = useState<SimState>('none')

  const scenarios: { id: SimState; label: string; description: string }[] = [
    { id: 'no_identity', label: 'No identity', description: 'Simulate zero connected identities (redirect to /connect)' },
    { id: 'captcha', label: 'CAPTCHA', description: 'Show NEEDS_YOU captcha explanation' },
    { id: 'approval', label: 'Approval required', description: 'Show approval explanation' },
    { id: 'selector_failure', label: 'Selector failure', description: 'Show ERROR recovery (open page and retry)' },
    { id: 'browser_unpaired', label: 'Browser unpaired', description: 'Show pair_browser explanation' },
  ]

  const handleSim = (id: SimState) => {
    setSim(id)
    if (id === 'no_identity') {
      router.push('/connect?from=human-test')
      return
    }
  }

  const handleResetBanner = () => {
    resetFirstRunCompleted()
    setSim('none')
    alert('Expectation banner will show again on next /app load.')
  }

  const needsYouExplanation = sim && sim !== 'no_identity' && sim !== 'selector_failure'
    ? getHumanExplanation(sim === 'browser_unpaired' ? 'pair_browser' : sim)
    : null
  const errorRecoveryPlan = sim === 'selector_failure'
    ? buildRecoveryPlan(undefined, { kind: 'error', data: { message: 'Selector not found: button.submit' }, message: 'Selector not found' })
    : null

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Human test mode</CardTitle>
            <CardDescription>
              Simulate pause and error states to test UX without touching real connectors.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {scenarios.map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded-lg border border-slate-200 bg-white p-3">
                <div>
                  <p className="font-medium text-slate-900">{s.label}</p>
                  <p className="text-sm text-slate-500">{s.description}</p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleSim(s.id)}
                >
                  Simulate
                </Button>
              </div>
            ))}
            <div className="pt-4 border-t border-slate-200">
              <Button variant="secondary" size="sm" onClick={handleResetBanner}>
                Reset expectation banner (show again on /app)
              </Button>
            </div>
          </CardContent>
        </Card>

        {needsYouExplanation && (
          <Card className="border-amber-200 bg-amber-50/50">
            <CardHeader>
              <CardTitle className="text-base">NEEDS_YOU explanation preview</CardTitle>
              <CardDescription>Format: WHY → WHAT TO DO → CTA</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <p><strong>Why:</strong> {needsYouExplanation.why}</p>
              <p><strong>What to do:</strong> {needsYouExplanation.whatToDo}</p>
              <p><strong>CTA:</strong> {needsYouExplanation.cta}</p>
            </CardContent>
          </Card>
        )}

        {errorRecoveryPlan && (
          <Card className="border-red-200 bg-red-50/50">
            <CardHeader>
              <CardTitle className="text-base">ERROR recovery plan preview</CardTitle>
              <CardDescription>Selector failure → explanation + steps + primary action</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <p><strong>Explanation:</strong> {errorRecoveryPlan.explanation}</p>
              <ul className="list-disc list-inside text-sm text-slate-700">
                {errorRecoveryPlan.recoverySteps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
              <p><strong>Primary action:</strong> {errorRecoveryPlan.primaryAction.label}</p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
