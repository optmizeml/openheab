/**
 * RECEIPT MODAL — Copy/Share Interface
 * 
 * Modal for viewing, copying, and downloading receipt artifacts.
 */

'use client'

import { useState, useEffect } from 'react'
import type { ReceiptEnvelope } from '@/lib/oom/receipt-artifact'

interface ReceiptModalProps {
  organizationId: string
  outcomeKey: string
  receiptLevel: 'none' | 'verified' | 'must_rely' | 'insured'
  guardianHalted: boolean
  onClose: () => void
}

export function ReceiptModal({
  organizationId,
  outcomeKey,
  receiptLevel,
  guardianHalted,
  onClose,
}: ReceiptModalProps) {
  const [activeTab, setActiveTab] = useState<'json' | 'text'>('json')
  const [envelope, setEnvelope] = useState<ReceiptEnvelope | null>(null)
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState<'json' | 'text' | null>(null)

  // Load receipt envelope
  useEffect(() => {
    if (organizationId && outcomeKey) {
      loadReceipt()
    }
  }, [organizationId, outcomeKey])

  async function loadReceipt() {
    try {
      const response = await fetch(
        `/api/org/${organizationId}/outcomes/${outcomeKey}/receipt`
      )
      if (!response.ok) {
        throw new Error('Failed to load receipt')
      }
      const data = await response.json()
      setEnvelope(data)
    } catch (error) {
      console.error('Failed to load receipt:', error)
    } finally {
      setLoading(false)
    }
  }

  async function handleCopy(format: 'json' | 'text') {
    try {
      if (format === 'json' && envelope) {
        await navigator.clipboard.writeText(JSON.stringify(envelope, null, 2))
      } else if (format === 'text') {
        const response = await fetch(
          `/api/org/${organizationId}/outcomes/${outcomeKey}/receipt?format=text`
        )
        const text = await response.text()
        await navigator.clipboard.writeText(text)
      }
      setCopied(format)
      setTimeout(() => setCopied(null), 2000)
    } catch (error) {
      console.error('Failed to copy:', error)
    }
  }

  async function handleDownload() {
    if (!envelope) return

    const blob = new Blob([JSON.stringify(envelope, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `receipt-${outcomeKey}-${Date.now()}.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  if (loading) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
        <div className="bg-white rounded-lg p-8">
          <p>Loading receipt...</p>
        </div>
      </div>
    )
  }

  if (!envelope) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
        <div className="bg-white rounded-lg p-8">
          <p className="text-red-600">Failed to load receipt</p>
          <button
            onClick={onClose}
            className="mt-4 px-4 py-2 bg-gray-200 rounded hover:bg-gray-300"
          >
            Close
          </button>
        </div>
      </div>
    )
  }

  // Get plain text receipt
  const plainText = envelope.artifact.proof.execution_event_id
    ? `Execution reference: ${envelope.artifact.proof.execution_event_id}\nReceipt level: ${envelope.artifact.receipt_level}\nVerify: ${envelope.artifact.proof.verify_url}\nState: ${envelope.artifact.state.value} (${envelope.artifact.state.finality})`
    : 'Receipt unavailable'

  // Microcopy based on receipt level
  const microcopy =
    receiptLevel === 'insured' || receiptLevel === 'must_rely'
      ? guardianHalted
        ? 'System in restricted mode; receipt is informational.'
        : 'Portable receipt. Paste into the counterparty ticket. No follow-up needed.'
      : receiptLevel === 'verified'
        ? 'Portable receipt. Counterparty can verify independently.'
        : 'Receipt available for reference.'

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 max-w-3xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold">Receipt</h2>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700"
          >
            ✕
          </button>
        </div>

        {/* Privacy Badge */}
        <div className="mb-4 p-2 bg-green-50 border border-green-200 rounded text-sm text-green-800">
          <strong>Privacy-safe:</strong> This receipt contains no personal information, amounts, or sensitive data.
        </div>

        {/* Microcopy */}
        <div className="mb-4 text-sm text-gray-700">{microcopy}</div>

        {/* Tabs */}
        <div className="flex gap-2 mb-4 border-b">
          <button
            onClick={() => setActiveTab('json')}
            className={`px-4 py-2 font-medium ${
              activeTab === 'json'
                ? 'border-b-2 border-blue-500 text-blue-600'
                : 'text-gray-600'
            }`}
          >
            JSON
          </button>
          <button
            onClick={() => setActiveTab('text')}
            className={`px-4 py-2 font-medium ${
              activeTab === 'text'
                ? 'border-b-2 border-blue-500 text-blue-600'
                : 'text-gray-600'
            }`}
          >
            Text
          </button>
        </div>

        {/* Content */}
        <div className="mb-4">
          {activeTab === 'json' ? (
            <pre className="bg-gray-50 p-4 rounded text-xs overflow-x-auto font-mono">
              {JSON.stringify(envelope, null, 2)}
            </pre>
          ) : (
            <pre className="bg-gray-50 p-4 rounded text-sm whitespace-pre-wrap font-mono">
              {plainText}
            </pre>
          )}
        </div>

        {/* Actions */}
        <div className="flex gap-2">
          <button
            onClick={() => handleCopy(activeTab)}
            className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
          >
            {copied === activeTab ? 'Copied!' : `Copy ${activeTab === 'json' ? 'JSON' : 'Text'}`}
          </button>
          {activeTab === 'json' && (
            <button
              onClick={handleDownload}
              className="px-4 py-2 bg-gray-200 text-gray-700 rounded hover:bg-gray-300"
            >
              Download JSON
            </button>
          )}
          <button
            onClick={() => {
              const verifyUrl = envelope.artifact.proof.verify_url
              if (verifyUrl) {
                navigator.clipboard.writeText(
                  `${window.location.origin}${verifyUrl}`
                )
                setCopied('text')
                setTimeout(() => setCopied(null), 2000)
              }
            }}
            className="px-4 py-2 bg-purple-600 text-white rounded hover:bg-purple-700"
          >
            {copied === 'text' ? 'Copied!' : 'Copy Verification Link'}
          </button>
        </div>
      </div>
    </div>
  )
}
