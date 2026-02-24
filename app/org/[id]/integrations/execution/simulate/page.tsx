/**
 * EXECUTION SIMULATION UI — Test plan generation without enqueuing
 */

'use client'

import { useState } from 'react'
import { useParams } from 'next/navigation'

export default function SimulatePage() {
  const params = useParams()
  const orgId = params?.id as string
  const [subjectType, setSubjectType] = useState('')
  const [subjectFingerprint, setSubjectFingerprint] = useState('')
  const [desiredState, setDesiredState] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<any>(null)

  const handleSimulate = async () => {
    if (!subjectType || !subjectFingerprint) return
    setLoading(true)
    try {
      const res = await fetch(`/api/org/${orgId}/execution/simulate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subjectType, subjectFingerprint, desiredState: desiredState || null }),
      })
      const data = await res.json()
      setResult(data)
    } catch (e) {
      setResult({ error: (e as Error).message })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-white p-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <h1 className="text-xl font-medium text-slate-900">Simulate execution plan</h1>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Subject type</label>
            <input
              type="text"
              value={subjectType}
              onChange={(e) => setSubjectType(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded text-sm"
              placeholder="e.g., jira_issue"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Subject fingerprint</label>
            <input
              type="text"
              value={subjectFingerprint}
              onChange={(e) => setSubjectFingerprint(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded text-sm"
              placeholder="e.g., PROJ-123"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Desired state (optional)</label>
            <input
              type="text"
              value={desiredState}
              onChange={(e) => setDesiredState(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded text-sm"
              placeholder="e.g., completed"
            />
          </div>

          <button
            onClick={handleSimulate}
            disabled={loading || !subjectType || !subjectFingerprint}
            className="px-4 py-2 bg-slate-900 text-white rounded text-sm hover:bg-slate-800 disabled:opacity-50"
          >
            {loading ? 'Simulating...' : 'Simulate'}
          </button>
        </div>

        {result && (
          <div className="mt-6 p-4 border border-slate-200 rounded">
            <h2 className="text-sm font-medium text-slate-700 mb-2">Result</h2>
            {result.error ? (
              <div className="text-sm text-red-600">{result.error}</div>
            ) : (
              <pre className="text-xs text-slate-600 overflow-auto">{JSON.stringify(result, null, 2)}</pre>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
