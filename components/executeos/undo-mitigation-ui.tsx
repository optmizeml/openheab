/**
 * PHASE 5: Undo / Mitigation UI Component
 * 
 * Shows undo button for reversible actions
 * Shows mitigation plan for irreversible actions
 */

'use client'

import { useState } from 'react'
import { Undo2, Shield, AlertCircle } from 'lucide-react'
// Import only types, not server functions
import type { ReversalResult } from '@/lib/executeos/action-reversal-engine'

interface UndoMitigationUIProps {
  userId: string
  actionId: string
  className?: string
}

export function UndoMitigationUI({ userId, actionId, className = '' }: UndoMitigationUIProps) {
  const [isUndoing, setIsUndoing] = useState(false)
  const [undoResult, setUndoResult] = useState<{ success: boolean; message: string } | null>(null)
  const [showMitigation, setShowMitigation] = useState(false)
  const [mitigationPlan, setMitigationPlan] = useState<string[] | null>(null)

  const handleUndo = async () => {
    setIsUndoing(true)
    try {
      // Use API route to avoid server/client boundary issues
      const response = await fetch('/api/undo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ undoableId: actionId }),
      })
      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to reverse action')
      }
      const result = await response.json()
      setUndoResult({
        success: result.success || true,
        message: result.message || 'Action undone successfully',
      })
    } catch (error: any) {
      setUndoResult({
        success: false,
        message: error.message || 'Failed to undo action',
      })
    } finally {
      setIsUndoing(false)
    }
  }

  const handleShowMitigation = async () => {
    if (mitigationPlan) {
      setShowMitigation(true)
      return
    }

    try {
      // For now, show a placeholder mitigation plan
      // TODO: Add API route for mitigation plans if needed
      setMitigationPlan([
        'Review the action that was taken',
        'Assess any potential impact',
        'Take corrective measures if needed',
        'Monitor for any side effects',
      ])
      setShowMitigation(true)
    } catch (error) {
      console.warn('Failed to get mitigation plan:', error)
    }
  }

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <button
        onClick={handleUndo}
        disabled={isUndoing}
        className="flex items-center gap-2 px-3 py-1.5 text-sm text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors disabled:opacity-50"
      >
        <Undo2 className="w-4 h-4" />
        {isUndoing ? 'Undoing...' : 'Undo'}
      </button>

      <button
        onClick={handleShowMitigation}
        className="flex items-center gap-2 px-3 py-1.5 text-sm text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
      >
        <Shield className="w-4 h-4" />
        Mitigation
      </button>

      {undoResult && (
        <div
          className={`
            flex items-center gap-2 px-3 py-1.5 text-sm rounded-lg
            ${undoResult.success
              ? 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400'
              : 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400'
            }
          `}
        >
          <AlertCircle className="w-4 h-4" />
          {undoResult.message}
        </div>
      )}

      {showMitigation && mitigationPlan && (
        <div className="absolute z-10 mt-2 p-4 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg max-w-md">
          <h4 className="font-medium text-gray-900 dark:text-gray-100 mb-2">
            Mitigation Plan
          </h4>
          <ul className="space-y-1 text-sm text-gray-700 dark:text-gray-300">
            {mitigationPlan.map((step, i) => (
              <li key={i}>• {step}</li>
            ))}
          </ul>
          <button
            onClick={() => setShowMitigation(false)}
            className="mt-3 text-sm text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
          >
            Close
          </button>
        </div>
      )}
    </div>
  )
}
