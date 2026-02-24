/**
 * Universal Input
 * The primary input for creating responsibilities
 * Calm, simple, outcome-first
 */

'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Sparkles, ArrowRight, Loader2, Settings2 } from 'lucide-react'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'

const placeholders = [
  'Handle my work admin',
  'Get me clients',
  'Handle my inbox',
  'Handle my job search',
  'Handle my household admin',
  'Run my social media',
  'Apply to jobs for me',
]

export function UniversalInput() {
  const router = useRouter()
  const [task, setTask] = useState('')
  const [loading, setLoading] = useState(false)
  const [showOptions, setShowOptions] = useState(false)
  const [speed, setSpeed] = useState<'normal' | 'fast'>('normal')
  const [risk, setRisk] = useState<'normal' | 'strict'>('normal')
  const [budget, setBudget] = useState<'none' | 'low' | 'medium' | 'high'>('none')
  const [placeholderIndex, setPlaceholderIndex] = useState(0)

  // Rotate placeholder
  useEffect(() => {
    const interval = setInterval(() => {
      setPlaceholderIndex((i) => (i + 1) % placeholders.length)
    }, 3000)
    return () => clearInterval(interval)
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!task.trim() || loading) return

    setLoading(true)

    try {
      const response = await fetch('/api/goals/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goalType: 'CUSTOM_EXECUTION',
          input: {
            intentText: task.trim(),
            speed,
            riskTolerance: risk,
            budget: budget !== 'none' ? budget : undefined,
            maxSteps: 15,
          },
        }),
      })

      if (!response.ok) {
        const error = await response.json()
        const errorMessage = error.message || error.error || 'Failed to start responsibility'
        const requestId = error.requestId ? ` (Request ID: ${error.requestId})` : ''
        throw new Error(`${errorMessage}${requestId}`)
      }

      const result = await response.json()
      
      if (!result.ok || !result.goalId) {
        throw new Error(result.message || 'Responsibility creation failed: No goal ID returned')
      }
      
      // Route to responsibility detail
      router.push(`/r/${result.goalId}`)
    } catch (err: any) {
      console.error('Responsibility creation error:', err)
      // Still redirect to show error on responsibility page
      // This ensures user always sees progress
      if (err.message.includes('goal ID')) {
        alert('Failed to create responsibility. Please try again.')
      } else {
        // Try to extract goalId from error or create a placeholder
        alert(`Error: ${err.message}`)
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="relative">
          <Textarea
            value={task}
            onChange={(e) => setTask(e.target.value)}
            placeholder={placeholders[placeholderIndex]}
            rows={4}
            disabled={loading}
            className="w-full text-lg border-2 border-slate-300 focus:border-indigo-500 focus:ring-indigo-500 rounded-xl resize-none pr-32 py-4 px-4"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                handleSubmit(e)
              }
            }}
          />
          <Button
            type="submit"
            disabled={loading || !task.trim()}
            className="absolute right-3 bottom-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white shadow-lg gap-2"
            size="sm"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Starting...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Hand this over
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </Button>
        </div>
        
        <p className="text-xs text-slate-500 text-center">
          Press Cmd/Ctrl + Enter to submit • I'll break it down and execute it step by step
        </p>

        {/* Optional Constraints (Collapsed by default) */}
        <Collapsible open={showOptions} onOpenChange={setShowOptions}>
          <CollapsibleTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-xs text-slate-500 hover:text-slate-700"
            >
              <Settings2 className="h-3 w-3 mr-1" />
              Options
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="space-y-3 pt-2">
            <div className="flex flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-600">Speed:</span>
                <Button
                  type="button"
                  variant={speed === 'normal' ? 'default' : 'outline'}
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => setSpeed('normal')}
                >
                  Normal
                </Button>
                <Button
                  type="button"
                  variant={speed === 'fast' ? 'default' : 'outline'}
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => setSpeed('fast')}
                >
                  Fast
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-600">Risk:</span>
                <Button
                  type="button"
                  variant={risk === 'normal' ? 'default' : 'outline'}
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => setRisk('normal')}
                >
                  Normal
                </Button>
                <Button
                  type="button"
                  variant={risk === 'strict' ? 'default' : 'outline'}
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => setRisk('strict')}
                >
                  Strict
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-600">Budget:</span>
                <Button
                  type="button"
                  variant={budget === 'none' ? 'default' : 'outline'}
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => setBudget('none')}
                >
                  None
                </Button>
                <Button
                  type="button"
                  variant={budget === 'low' ? 'default' : 'outline'}
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => setBudget('low')}
                >
                  £
                </Button>
                <Button
                  type="button"
                  variant={budget === 'medium' ? 'default' : 'outline'}
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => setBudget('medium')}
                >
                  ££
                </Button>
              </div>
            </div>
          </CollapsibleContent>
        </Collapsible>
      </form>
    </div>
  )
}
