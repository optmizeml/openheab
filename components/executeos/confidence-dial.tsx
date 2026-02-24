/**
 * PHASE 6: Confidence Dial UI Component
 * 
 * Allows users to control output confidence level:
 * - Conservative
 * - Standard
 * - Aggressive
 */

'use client'

import { useState, useEffect } from 'react'
import { Gauge, Shield, Zap, TrendingUp } from 'lucide-react'
import type { ConfidenceLevel } from '@/lib/executeos/confidence-dial'

interface ConfidenceDialProps {
  userId: string
  className?: string
}

export function ConfidenceDial({ userId, className = '' }: ConfidenceDialProps) {
  const [level, setLevel] = useState<ConfidenceLevel>('standard')
  const [isLoading, setIsLoading] = useState(true)

  const loadLevel = async () => {
    try {
      // Use API route to avoid server/client boundary issues
      const response = await fetch('/api/confidence-dial')
      if (response.ok) {
        const data = await response.json()
        if (data.ok && data.data) {
          setLevel(data.data.level)
        }
      }
    } catch (error) {
      console.warn('Failed to load confidence dial:', error)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadLevel()
  }, [userId])

  const handleChange = async (newLevel: ConfidenceLevel) => {
    setLevel(newLevel)
    try {
      // Use API route to avoid server/client boundary issues
      const response = await fetch('/api/confidence-dial', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ level: newLevel }),
      })
      if (!response.ok) {
        throw new Error('Failed to save')
      }
    } catch (error) {
      console.warn('Failed to save confidence dial:', error)
      // Revert on error
      loadLevel()
    }
  }

  if (isLoading) {
    return null
  }

  const levels: Array<{ value: ConfidenceLevel; label: string; icon: any; description: string }> = [
    {
      value: 'conservative',
      label: 'Conservative',
      icon: Shield,
      description: 'Cautious, measured language',
    },
    {
      value: 'standard',
      label: 'Standard',
      icon: Gauge,
      description: 'Balanced, confident',
    },
    {
      value: 'aggressive',
      label: 'Aggressive',
      icon: Zap,
      description: 'Bold, assertive',
    },
  ]

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <TrendingUp className="w-4 h-4 text-gray-500 dark:text-gray-400" />
      <span className="text-sm text-gray-600 dark:text-gray-400">Confidence:</span>
      <div className="flex gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-1">
        {levels.map((lvl) => {
          const Icon = lvl.icon
          const isActive = level === lvl.value
          return (
            <button
              key={lvl.value}
              onClick={() => handleChange(lvl.value)}
              className={`
                flex items-center gap-1 px-3 py-1 rounded text-sm transition-colors
                ${isActive
                  ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 shadow-sm'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100'
                }
              `}
              title={lvl.description}
            >
              <Icon className="w-4 h-4" />
              <span>{lvl.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
