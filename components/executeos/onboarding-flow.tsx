/**
 * PHASE 9: Onboarding Flow UI Component
 * 
 * Golden First Task flow
 * Works in under 60 seconds
 * Produces immediate proof
 * Generates shareable receipt
 */

'use client'

import { useState, useEffect } from 'react'
import { Sparkles, CheckCircle2, Share2 } from 'lucide-react'
// Dynamic import to avoid server/client boundary issues
// Functions will be imported when needed

interface OnboardingFlowProps {
  userId: string
  onComplete?: () => void
}

export function OnboardingFlow({ userId, onComplete }: OnboardingFlowProps) {
  const [step, setStep] = useState<'intro' | 'task' | 'complete'>('intro')
  const [task, setTask] = useState<any>(null)
  const [result, setResult] = useState<any>(null)
  const [isExecuting, setIsExecuting] = useState(false)

  useEffect(() => {
    async function loadTask() {
      try {
        // Use API route to avoid server/client boundary issues
        const response = await fetch('/api/onboarding/golden-task')
        if (response.ok) {
          const data = await response.json()
          if (data.task) {
            setTask(data.task)
          }
        }
      } catch (error) {
        console.warn('Failed to load golden task:', error)
      }
    }
    loadTask()
  }, [userId])

  const handleStart = async () => {
    if (!task) return

    setIsExecuting(true)
    setStep('task')
    try {
      // Use API route to avoid server/client boundary issues
      const response = await fetch('/api/onboarding/golden-task', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ task, simulate: false }),
      })
      if (response.ok) {
        const data = await response.json()
        if (data.success) {
          setResult(data)
          setStep('complete')
        } else {
          throw new Error(data.error || 'Failed to execute')
        }
      } else {
        const error = await response.json()
        throw new Error(error.error || 'Failed to execute')
      }
    } catch (error: any) {
      console.warn('Failed to execute golden task:', error)
      setResult({ error: error.message || 'Failed to execute task' })
      setStep('complete')
    } finally {
      setIsExecuting(false)
    }
  }

  const handleShare = () => {
    if (result?.receipt) {
      // Copy receipt to clipboard
      navigator.clipboard.writeText(result.receipt)
      // Show toast or notification
    }
  }

  if (!task) {
    return null // User already completed onboarding
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-lg w-full mx-4">
        {step === 'intro' && (
          <div className="p-6">
            <div className="flex items-center gap-3 mb-4">
              <Sparkles className="w-8 h-8 text-blue-600 dark:text-blue-500" />
              <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                Welcome to ExecuteOS
              </h2>
            </div>
            <p className="text-gray-700 dark:text-gray-300 mb-6">
              Let's start with your first task. I'll help you create something useful right away.
            </p>
            <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-lg mb-6">
              <h3 className="font-medium text-gray-900 dark:text-gray-100 mb-2">
                {task.title}
              </h3>
              <p className="text-sm text-gray-700 dark:text-gray-300">
                {task.description}
              </p>
            </div>
            <button
              onClick={handleStart}
              className="w-full px-4 py-3 bg-blue-600 dark:bg-blue-700 text-white rounded-lg hover:bg-blue-700 dark:hover:bg-blue-800 transition-colors font-medium"
            >
              Let's do it
            </button>
          </div>
        )}

        {step === 'task' && isExecuting && (
          <div className="p-6 text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4" />
            <p className="text-gray-700 dark:text-gray-300">Working on it...</p>
          </div>
        )}

        {step === 'complete' && result && (
          <div className="p-6">
            <div className="flex items-center gap-3 mb-4">
              <CheckCircle2 className="w-8 h-8 text-green-600 dark:text-green-500" />
              <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                Done!
              </h2>
            </div>
            <div className="mb-6">
              {result.teachingMessage && (
                <div className="bg-green-50 dark:bg-green-900/20 p-4 rounded-lg mb-4">
                  <div
                    className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-line"
                    dangerouslySetInnerHTML={{ __html: result.teachingMessage.replace(/\n/g, '<br />') }}
                  />
                </div>
              )}
              {result.receipt && (
                <div className="bg-gray-50 dark:bg-gray-700 p-4 rounded-lg mb-4">
                  <div className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-line">
                    {result.receipt}
                  </div>
                </div>
              )}
            </div>
            <div className="flex gap-2">
              {result.receipt && (
                <button
                  onClick={handleShare}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
                >
                  <Share2 className="w-4 h-4" />
                  Share
                </button>
              )}
              <button
                onClick={onComplete}
                className="flex-1 px-4 py-2 bg-blue-600 dark:bg-blue-700 text-white rounded-lg hover:bg-blue-700 dark:hover:bg-blue-800 transition-colors font-medium"
              >
                Continue
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
