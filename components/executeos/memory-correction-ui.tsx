/**
 * PHASE 7: Memory Correction UI Component
 * 
 * Allows users to:
 * - Review what system remembers
 * - Forget beliefs
 * - Correct beliefs
 */

'use client'

import { useState, useEffect } from 'react'
import { Brain, X, Edit, Trash2 } from 'lucide-react'
// Import only types, not server functions
import type { MemoryReview } from '@/lib/executeos/memory-correction'

interface MemoryCorrectionUIProps {
  userId: string
  className?: string
}

export function MemoryCorrectionUI({ userId, className = '' }: MemoryCorrectionUIProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [memories, setMemories] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(false)

  const loadMemories = async () => {
    setIsLoading(true)
    try {
      // Use API route to avoid server/client boundary issues
      const response = await fetch('/api/memory/review?limit=50')
      if (response.ok) {
        const data = await response.json()
        if (data.ok && data.data) {
          setMemories(data.data.beliefs || [])
        }
      }
    } catch (error) {
      console.warn('Failed to load memories:', error)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    if (isOpen) {
      loadMemories()
    }
  }, [isOpen, userId])

  const handleForget = async (beliefId: string) => {
    try {
      // Use API route to avoid server/client boundary issues
      const response = await fetch('/api/memory/forget', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ beliefId, reason: 'User requested to forget' }),
      })
      if (response.ok) {
        await loadMemories()
      } else {
        const error = await response.json()
        console.warn('Failed to forget belief:', error)
      }
    } catch (error) {
      console.warn('Failed to forget belief:', error)
    }
  }

  const handleCorrect = async (beliefId: string, correction: string) => {
    try {
      // Use API route to avoid server/client boundary issues
      const response = await fetch('/api/memory/correct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ beliefId, correction }),
      })
      if (response.ok) {
        await loadMemories()
      } else {
        const error = await response.json()
        console.warn('Failed to correct belief:', error)
      }
    } catch (error) {
      console.warn('Failed to correct belief:', error)
    }
  }

  return (
    <div className={className}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-3 py-1.5 text-sm text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
      >
        <Brain className="w-4 h-4" />
        <span>Memory</span>
      </button>

      {isOpen && (
        <div className="absolute z-10 mt-2 p-4 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg max-w-2xl max-h-96 overflow-y-auto">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
              What I Remember
            </h3>
            <button
              onClick={() => setIsOpen(false)}
              className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {isLoading ? (
            <div className="text-center py-8 text-gray-500 dark:text-gray-400">
              Loading memories...
            </div>
          ) : memories.length === 0 ? (
            <div className="text-center py-8 text-gray-500 dark:text-gray-400">
              No memories stored yet.
            </div>
          ) : (
            <div className="space-y-3">
              {memories.map((memory) => (
                <div
                  key={memory.id}
                  className="p-3 bg-gray-50 dark:bg-gray-700 rounded-lg"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="text-sm font-medium text-gray-900 dark:text-gray-100">
                        {memory.entityType}.{memory.attribute}
                      </div>
                      <div className="text-sm text-gray-700 dark:text-gray-300 mt-1">
                        {JSON.stringify(memory.value)}
                      </div>
                      <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                        Confidence: {Math.round(memory.confidence * 100)}% •{' '}
                        {new Date(memory.timestamp).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <button
                        onClick={() => {
                          const correction = prompt('What should this be instead?')
                          if (correction) {
                            handleCorrect(memory.id, correction)
                          }
                        }}
                        className="p-1 text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                        title="Correct this"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleForget(memory.id)}
                        className="p-1 text-gray-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                        title="Forget this"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
