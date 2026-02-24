/**
 * PHASE 3: Panic Confirmation Modal
 * 
 * Shows when panic language detected
 * Asks for confirmation with clear choices
 * Defaults to NOT executing
 */

'use client'

import { AlertTriangle, X } from 'lucide-react'

interface PanicConfirmModalProps {
  isOpen: boolean
  message: string
  clarificationQuestion?: string
  clarificationOptions?: Array<{ label: string; value: string; explanation?: string }>
  onConfirm: (value: string) => void
  onCancel: () => void
}

export function PanicConfirmModal({
  isOpen,
  message,
  clarificationQuestion,
  clarificationOptions,
  onConfirm,
  onCancel,
}: PanicConfirmModalProps) {
  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-md w-full mx-4">
        <div className="p-6">
          <div className="flex items-start gap-4">
            <div className="flex-shrink-0">
              <AlertTriangle className="w-6 h-6 text-yellow-600 dark:text-yellow-500" />
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
                I noticed something
              </h3>
              <p className="text-gray-700 dark:text-gray-300 mb-4">{message}</p>

              {clarificationQuestion && (
                <p className="text-sm font-medium text-gray-900 dark:text-gray-100 mb-3">
                  {clarificationQuestion}
                </p>
              )}

              {clarificationOptions && clarificationOptions.length > 0 && (
                <div className="space-y-2">
                  {clarificationOptions.map((option, i) => (
                    <button
                      key={i}
                      onClick={() => onConfirm(option.value)}
                      className={`
                        w-full text-left p-3 rounded-lg border transition-colors
                        ${
                          option.value === 'stop_all' || option.value === 'cancel'
                            ? 'border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30'
                            : 'border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600'
                        }
                      `}
                    >
                      <div className="font-medium text-gray-900 dark:text-gray-100">
                        {option.label}
                      </div>
                      {option.explanation && (
                        <div className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                          {option.explanation}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              )}

              {(!clarificationOptions || clarificationOptions.length === 0) && (
                <div className="flex gap-2 mt-4">
                  <button
                    onClick={() => onConfirm('continue')}
                    className="flex-1 px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-900 dark:text-gray-100 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
                  >
                    Continue
                  </button>
                  <button
                    onClick={onCancel}
                    className="flex-1 px-4 py-2 bg-red-600 dark:bg-red-700 text-white rounded-lg hover:bg-red-700 dark:hover:bg-red-800 transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
            <button
              onClick={onCancel}
              className="flex-shrink-0 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
