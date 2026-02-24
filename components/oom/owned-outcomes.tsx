/**
 * OUTCOME OWNERSHIP MODE — UI Component
 * 
 * Displays owned outcomes (not tasks, not workflows).
 * Uses outcome language: "owned", "maintained", "degraded", "broken".
 * Zero task language: no "run", "job", "completed".
 */

'use client'

import { useEffect, useState } from 'react'
import type { OutcomeOwnership } from '@/lib/oom/outcome-ownership'
import { getReceiptCopy } from '@/lib/oom/receipt-copy'
import { ReceiptModal } from '@/components/oom/receipt-modal'
import Link from 'next/link'

interface OwnedOutcomesProps {
  organizationId: string
}

export function OwnedOutcomes({ organizationId }: OwnedOutcomesProps) {
  const [outcomes, setOutcomes] = useState<OutcomeOwnership[]>([])
  const [loading, setLoading] = useState(true)
  const [guardianHalted, setGuardianHalted] = useState(false)
  const [receiptModalOpen, setReceiptModalOpen] = useState(false)
  const [selectedOutcomeKey, setSelectedOutcomeKey] = useState<string | null>(null)

  useEffect(() => {
    loadOutcomes()
  }, [organizationId])

  async function loadOutcomes() {
    try {
      const response = await fetch(`/api/org/${organizationId}/outcomes`)
      if (!response.ok) {
        throw new Error('Failed to load outcomes')
      }
      const data = await response.json()
      setOutcomes(data)

      // Check guardian status from header
      const guardianHeader = response.headers.get('X-ExecutionOS-Guardian-Status')
      setGuardianHalted(guardianHeader === 'halted' || guardianHeader === 'frozen' || guardianHeader === 'unsafe')
    } catch (error) {
      console.error('Failed to load outcomes:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return <div className="p-8">Loading outcomes...</div>
  }

  const owned = outcomes.filter((o) => o.status === 'owned')
  const watching = outcomes.filter((o) => o.status === 'watching')
  const degraded = outcomes.filter((o) => o.status === 'degraded')
  const broken = outcomes.filter((o) => o.status === 'broken')

  return (
    <div className="p-8 space-y-8">
      {guardianHalted && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
          <div className="flex items-center">
            <span className="text-red-800 font-semibold">⚠️ Protocol Guardian: System Halted</span>
          </div>
          <p className="text-red-700 text-sm mt-2">
            OpenHeab protocol integrity checks have detected violations. System is in halted mode.
            Outcomes cannot be claimed as owned until protocol integrity is restored.
          </p>
        </div>
      )}

      <div className="space-y-6">
        {/* Owned Section */}
        <section>
          <h2 className="text-2xl font-bold mb-4">Owned ({owned.length})</h2>
          <div className="space-y-3">
            {owned.map((outcome) => (
              <OutcomeCard key={outcome.outcome_key} outcome={outcome} guardianHalted={guardianHalted} onSelectReceipt={(key) => { setSelectedOutcomeKey(key); setReceiptModalOpen(true) }} organizationId={organizationId} />
            ))}
            {owned.length === 0 && (
              <p className="text-gray-500 text-sm">No outcomes currently owned.</p>
            )}
          </div>
        </section>

        {/* Watching Section */}
        <section>
          <h2 className="text-2xl font-bold mb-4">Watching ({watching.length})</h2>
          <div className="space-y-3">
            {watching.map((outcome) => (
              <OutcomeCard key={outcome.outcome_key} outcome={outcome} guardianHalted={guardianHalted} onSelectReceipt={(key) => { setSelectedOutcomeKey(key); setReceiptModalOpen(true) }} organizationId={organizationId} />
            ))}
            {watching.length === 0 && (
              <p className="text-gray-500 text-sm">No outcomes being watched.</p>
            )}
          </div>
        </section>

        {/* Degraded Section */}
        <section>
          <h2 className="text-2xl font-bold mb-4">Degraded ({degraded.length})</h2>
          <div className="space-y-3">
            {degraded.map((outcome) => (
              <OutcomeCard key={outcome.outcome_key} outcome={outcome} guardianHalted={guardianHalted} onSelectReceipt={(key) => { setSelectedOutcomeKey(key); setReceiptModalOpen(true) }} organizationId={organizationId} />
            ))}
            {degraded.length === 0 && (
              <p className="text-gray-500 text-sm">No degraded outcomes.</p>
            )}
          </div>
        </section>

        {/* Broken Section */}
        <section>
          <h2 className="text-2xl font-bold mb-4">Broken ({broken.length})</h2>
          <div className="space-y-3">
            {broken.map((outcome) => (
              <OutcomeCard key={outcome.outcome_key} outcome={outcome} guardianHalted={guardianHalted} onSelectReceipt={(key) => { setSelectedOutcomeKey(key); setReceiptModalOpen(true) }} organizationId={organizationId} />
            ))}
            {broken.length === 0 && (
              <p className="text-gray-500 text-sm">No broken outcomes.</p>
            )}
          </div>
        </section>
      </div>

      {/* Receipt Modal */}
      {receiptModalOpen && selectedOutcomeKey && (
        // eslint-disable-next-line react/jsx-no-undef
        <ReceiptModal
          organizationId={organizationId}
          outcomeKey={selectedOutcomeKey}
          receiptLevel={
            outcomes.find((o) => o.outcome_key === selectedOutcomeKey)?.receipt_level ||
            'none'
          }
          guardianHalted={guardianHalted}
          onClose={() => {
            setReceiptModalOpen(false)
            setSelectedOutcomeKey(null)
          }}
        />
      )}
    </div>
  )
}

function OutcomeCard({
  outcome,
  guardianHalted,
  onSelectReceipt,
  organizationId,
}: {
  outcome: OutcomeOwnership
  guardianHalted: boolean
  onSelectReceipt: (outcomeKey: string) => void
  organizationId: string
}) {
  const statusColors = {
    owned: 'bg-green-100 text-green-800 border-green-200',
    watching: 'bg-blue-100 text-blue-800 border-blue-200',
    degraded: 'bg-yellow-100 text-yellow-800 border-yellow-200',
    broken: 'bg-red-100 text-red-800 border-red-200',
  }

  const statusLabels = {
    owned: 'Owned',
    watching: 'Watching',
    degraded: 'Degraded',
    broken: 'Broken',
  }

  // Get receipt copy
  const receiptLevel = outcome.receipt_level || 'none'
  const receiptCopy = getReceiptCopy(receiptLevel)
  const showNeverCheckAgain = !guardianHalted && (receiptLevel === 'must_rely' || receiptLevel === 'insured')

  // Receipt badge colors
  const receiptBadgeColors = {
    verified: 'bg-blue-100 text-blue-800 border-blue-300',
    must_rely: 'bg-purple-100 text-purple-800 border-purple-300',
    insured: 'bg-green-100 text-green-800 border-green-300',
  }

  return (
    <div className="border rounded-lg p-4 bg-white">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-3 mb-2 flex-wrap">
            <span
              className={`px-2 py-1 rounded text-xs font-semibold border ${statusColors[outcome.status]}`}
            >
              {statusLabels[outcome.status]}
            </span>
            <span className="text-xs text-gray-500 uppercase">{outcome.category}</span>
            
            {/* Receipt Badge */}
            {receiptLevel !== 'none' && (
              <Link
                href={outcome.receipt_uri || '#'}
                className={`px-2 py-1 rounded text-xs font-bold border ${receiptBadgeColors[receiptLevel]} hover:opacity-80 transition-opacity`}
                target={outcome.receipt_uri ? '_blank' : undefined}
              >
                {receiptCopy.badge}
              </Link>
            )}
          </div>
          <h3 className="font-semibold text-lg mb-2">{outcome.title}</h3>

          {/* Never Check Again Message */}
          {showNeverCheckAgain && (
            <div className="mb-3 p-2 bg-green-50 border border-green-200 rounded text-sm text-green-800">
              ✓ {receiptCopy.message}
            </div>
          )}

          {/* Proof Link */}
          {outcome.last_execution_event_id && (
            <div className="text-sm text-gray-600 mb-2">
              <span className="font-medium">Last proof:</span>{' '}
              <Link
                href={`/api/verify/event/${outcome.last_execution_event_id}`}
                target="_blank"
                className="text-blue-600 hover:underline font-mono text-xs"
              >
                {outcome.last_execution_event_id}
              </Link>
            </div>
          )}

          {/* Protocol Fields */}
          <div className="flex flex-wrap gap-4 text-sm text-gray-600 mt-3">
            {outcome.canonical !== undefined && (
              <span>
                <span className="font-medium">Canonical:</span>{' '}
                {outcome.canonical ? 'yes' : 'no'}
              </span>
            )}
            {outcome.reliance && (
              <span>
                <span className="font-medium">Reliance:</span> {outcome.reliance}
              </span>
            )}
            {outcome.finality && (
              <span>
                <span className="font-medium">Finality:</span> {outcome.finality}
              </span>
            )}
            {outcome.assumed && (
              <span className="text-green-700 font-medium">Assumed</span>
            )}
          </div>

          {/* Degraded Reason */}
          {outcome.degraded_reason_code && (
            <div className="mt-2 text-sm text-yellow-700">
              <span className="font-medium">Reason:</span>{' '}
              {outcome.degraded_reason_code.replace(/_/g, ' ')}
            </div>
          )}

          {/* Reliance Window Expiry */}
          {outcome.reliance_window_expires_at && (
            <div className="mt-2 text-xs text-purple-700 font-medium">
              Reliance window expires: {new Date(outcome.reliance_window_expires_at).toLocaleString()}
            </div>
          )}

          {/* Receipt Actions */}
          {receiptLevel !== 'none' && (
            <div className="mt-4 flex gap-2 flex-wrap">
              <button
                onClick={() => onSelectReceipt(outcome.outcome_key)}
                className="px-3 py-1.5 text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 rounded hover:bg-blue-100 transition-colors"
              >
                View Receipt
              </button>
              <ReceiptActions
                organizationId={organizationId}
                outcomeKey={outcome.outcome_key}
                receiptLevel={receiptLevel}
                verifyEventUrl={outcome.last_execution_event_id ? `/verify/event/${outcome.last_execution_event_id}` : ''}
                guardianHalted={guardianHalted}
              />
            </div>
          )}

          {/* Helper Text for must_rely/insured */}
          {(receiptLevel === 'must_rely' || receiptLevel === 'insured') && !guardianHalted && (
            <div className="mt-3 text-xs text-gray-600 italic">
              Paste this receipt into Jira/Xero/Okta notes — it's portable proof.
            </div>
          )}

          {/* Guardian Degraded Warning */}
          {guardianHalted && receiptLevel !== 'none' && (
            <div className="mt-3 text-xs text-yellow-700 font-medium">
              ⚠ System integrity degraded — receipt limited.
            </div>
          )}

          {/* Verification Times */}
          {outcome.last_verified_at && (
            <div className="mt-2 text-xs text-gray-500">
              Last verified: {new Date(outcome.last_verified_at).toLocaleString()}
            </div>
          )}
          {outcome.next_reverification_at && (
            <div className="text-xs text-gray-500">
              Next verification: {new Date(outcome.next_reverification_at).toLocaleString()}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function ReceiptActions({
  organizationId,
  outcomeKey,
  receiptLevel,
  verifyEventUrl,
  guardianHalted,
}: {
  organizationId: string
  outcomeKey: string
  receiptLevel: string
  verifyEventUrl: string
  guardianHalted: boolean
}) {
  const [copying, setCopying] = useState(false)
  const [sharing, setSharing] = useState(false)

  async function handleCopyReceipt() {
    try {
      setCopying(true)
      const response = await fetch(
        `/api/org/${organizationId}/outcomes/${outcomeKey}/receipt?format=text`
      )
      if (!response.ok) {
        throw new Error('Failed to fetch receipt')
      }
      const text = await response.text()
      await navigator.clipboard.writeText(text)
      showToast('Receipt copied')
    } catch (error) {
      console.error('Failed to copy receipt:', error)
      showToast('Failed to copy receipt', 'error')
    } finally {
      setCopying(false)
    }
  }

  async function handleShareVerificationLink() {
    try {
      setSharing(true)
      if (!verifyEventUrl) {
        throw new Error('No verification URL available')
      }
      const fullUrl = `${window.location.origin}${verifyEventUrl}`
      await navigator.clipboard.writeText(fullUrl)
      showToast('Verification link copied')
    } catch (error) {
      console.error('Failed to copy link:', error)
      showToast('Failed to copy link', 'error')
    } finally {
      setSharing(false)
    }
  }

  function showToast(message: string, type: 'success' | 'error' = 'success') {
    // Simple toast implementation
    const toast = document.createElement('div')
    toast.className = `fixed bottom-4 right-4 px-4 py-2 rounded shadow-lg z-50 ${
      type === 'error' ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'
    }`
    toast.textContent = message
    document.body.appendChild(toast)
    setTimeout(() => {
      toast.remove()
    }, 3000)
  }

  return (
    <>
      <button
        onClick={handleCopyReceipt}
        disabled={copying || guardianHalted}
        className="px-3 py-1.5 text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 rounded hover:bg-blue-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        {copying ? 'Copying...' : 'Copy Receipt'}
      </button>
      {verifyEventUrl && (
        <button
          onClick={handleShareVerificationLink}
          disabled={sharing}
          className="px-3 py-1.5 text-xs font-medium bg-purple-50 text-purple-700 border border-purple-200 rounded hover:bg-purple-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {sharing ? 'Copying...' : 'Share Verification Link'}
        </button>
      )}
    </>
  )
}
