/**
 * ExecutionOS V5.2 — Demo mode. No install required. Deterministic simulation.
 */

'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { AhaOutcomeBanner } from '@/components/operator/aha-outcome-banner'

const DEMO_SCENARIOS = [
  { id: 'billing', text: 'Fix my Stripe billing access mismatch', executionEventId: 'demo-20240207-143022-BILL' },
  { id: 'support', text: 'Close this support ticket and notify Slack', executionEventId: 'demo-20240207-143022-SUPP' },
  { id: 'dev', text: 'Fix the failing tests and push a PR', executionEventId: 'demo-20240207-143022-DEV' },
] as const

export default function DemoPage() {
  const router = useRouter()
  const [selectedScenario, setSelectedScenario] = useState<string | null>(null)
  const [step, setStep] = useState<'input' | 'approval' | 'executing' | 'completed'>('input')
  const [executionEventId, setExecutionEventId] = useState<string | null>(null)

  const handleCommand = (scenario: typeof DEMO_SCENARIOS[number]) => {
    setSelectedScenario(scenario.id)
    setStep('approval')
  }

  const handleApprove = () => {
    setStep('executing')
    setTimeout(() => {
      setStep('completed')
      setExecutionEventId(selectedScenario === 'billing' ? DEMO_SCENARIOS[0].executionEventId : selectedScenario === 'support' ? DEMO_SCENARIOS[1].executionEventId : DEMO_SCENARIOS[2].executionEventId)
    }, 1500)
  }

  const handleDeny = () => {
    setStep('input')
    setSelectedScenario(null)
  }

  const handleViewVerification = () => {
    if (executionEventId) {
      router.push(`/public/v/${executionEventId}`)
    }
  }

  return (
    <main className="min-h-screen bg-white p-4 max-w-lg mx-auto">
      <div className="mb-4 text-xs text-slate-500 border-b border-slate-200 pb-2">Demo mode</div>
      <h1 className="text-lg font-medium text-slate-900 mb-4">Try OpenHeab</h1>
      
      {step === 'input' && (
        <div className="space-y-3">
          <p className="text-sm text-slate-600 mb-4">Choose a scenario to see how it works:</p>
          {DEMO_SCENARIOS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => handleCommand(s)}
              className="w-full text-left rounded-lg border border-slate-200 bg-white p-4 hover:bg-slate-50"
            >
              <p className="text-sm font-medium text-slate-900">{s.text}</p>
            </button>
          ))}
        </div>
      )}

      {step === 'approval' && selectedScenario && (
        <div className="space-y-3">
          <p className="text-sm font-medium text-slate-900 mb-2">Action required.</p>
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-sm font-bold text-slate-900 mb-2">Confirmation required.</p>
            <p className="text-xs text-slate-600 mb-2">This action needs your approval.</p>
            <p className="text-xs text-slate-600 mb-3">Approve to proceed.</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleApprove}
                className="rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800"
              >
                Approve
              </button>
              <button
                type="button"
                onClick={handleDeny}
                className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Not now
              </button>
            </div>
          </div>
        </div>
      )}

      {step === 'executing' && (
        <div className="text-center py-8">
          <p className="text-sm text-slate-600">Handling it...</p>
        </div>
      )}

      {step === 'completed' && executionEventId && (
        <div className="space-y-3">
          {executionEventId && <AhaOutcomeBanner executionEventId={executionEventId} />}
          <button
            type="button"
            onClick={handleViewVerification}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            View verification page
          </button>
          <button
            type="button"
            onClick={() => {
              setStep('input')
              setSelectedScenario(null)
              setExecutionEventId(null)
            }}
            className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
          >
            Try another scenario
          </button>
        </div>
      )}
    </main>
  )
}
