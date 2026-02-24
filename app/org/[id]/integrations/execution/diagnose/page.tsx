/**
 * EXECUTION DIAGNOSIS PAGE — Self-service "Why didn't it execute?"
 * 
 * Execution Reliability Contract (ERC): Zero-support diagnosis
 */

'use client'

import { useState } from 'react'
import { useParams, useRouter } from 'next/navigation'

export default function DiagnosePage() {
  const params = useParams()
  const router = useRouter()
  const orgId = params?.id as string

  const [subjectType, setSubjectType] = useState('')
  const [subjectFingerprint, setSubjectFingerprint] = useState('')
  const [loading, setLoading] = useState(false)
  const [diagnosis, setDiagnosis] = useState<any>(null)
  const [error, setError] = useState<string | null>(null)

  const handleDiagnose = async () => {
    if (!subjectType || !subjectFingerprint) {
      setError('Subject type and fingerprint required')
      return
    }

    setLoading(true)
    setError(null)

    try {
      const res = await fetch(
        `/api/org/${orgId}/execution/diagnose?subject_type=${encodeURIComponent(subjectType)}&subject_fingerprint=${encodeURIComponent(subjectFingerprint)}`
      )
      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || 'Diagnosis failed')
      }

      setDiagnosis(data)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to diagnose')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-2xl font-semibold text-slate-900 mb-6">Execution Diagnosis</h1>

        <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6 mb-6">
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Subject Type
              </label>
              <input
                type="text"
                value={subjectType}
                onChange={(e) => setSubjectType(e.target.value)}
                placeholder="e.g., invoice, ticket, task"
                className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Subject Fingerprint
              </label>
              <input
                type="text"
                value={subjectFingerprint}
                onChange={(e) => setSubjectFingerprint(e.target.value)}
                placeholder="e.g., inv-123, ticket-456"
                className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              />
            </div>

            <button
              onClick={handleDiagnose}
              disabled={loading || !subjectType || !subjectFingerprint}
              className="px-4 py-2 bg-slate-900 text-white rounded-md text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Diagnosing...' : 'Diagnose'}
            </button>
          </div>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}

        {diagnosis && (
          <div className="space-y-6">
            <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6">
              <h2 className="text-lg font-semibold text-slate-900 mb-4">Blocking Reasons</h2>
              {diagnosis.blockingReasons && diagnosis.blockingReasons.length > 0 ? (
                <div className="space-y-3">
                  {diagnosis.blockingReasons.map((reason: any, idx: number) => (
                    <div
                      key={idx}
                      className="border-l-4 border-slate-400 pl-4 py-2 bg-slate-50 rounded"
                    >
                      <div className="text-sm font-medium text-slate-900">{reason.reason}</div>
                      <div className="text-sm text-slate-600 mt-1">{reason.fix}</div>
                      {reason.nextRetryAt && (
                        <div className="text-xs text-slate-500 mt-1">
                          Retry after: {new Date(reason.nextRetryAt).toLocaleString()}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-600">No blocking reasons found. Execution should proceed.</p>
              )}
            </div>

            {diagnosis.recentFeedEvents && diagnosis.recentFeedEvents.length > 0 && (
              <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-4">Recent Feed Events</h2>
                <div className="space-y-2">
                  {diagnosis.recentFeedEvents.map((event: any, idx: number) => (
                    <div key={idx} className="text-sm text-slate-700 border-b border-slate-100 pb-2">
                      <span className="font-medium">{event.status}:</span> {event.summary}
                      <span className="text-xs text-slate-500 ml-2">
                        {new Date(event.createdAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {diagnosis.recentRuns && diagnosis.recentRuns.length > 0 && (
              <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-4">Recent Runs</h2>
                <div className="space-y-2">
                  {diagnosis.recentRuns.map((run: any, idx: number) => (
                    <div key={idx} className="text-sm text-slate-700 border-b border-slate-100 pb-2">
                      <span className="font-medium">{run.plane}:</span> {run.status}
                      {run.errorCode && <span className="text-red-600 ml-2">({run.errorCode})</span>}
                      {run.finishedAt && (
                        <span className="text-xs text-slate-500 ml-2">
                          {new Date(run.finishedAt).toLocaleString()}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
