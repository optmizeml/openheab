'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Loader2, Sparkles, ArrowRight } from 'lucide-react'

export function UniversalTaskInput() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [task, setTask] = useState('')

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
            speed: 'normal',
            riskTolerance: 'medium',
            maxSteps: 15, // Allow more steps for complex tasks
          },
        }),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to start task')
      }

      const result = await response.json()
      
      if (!result.goalId) {
        throw new Error('Task creation failed: No goal ID returned')
      }
      
      router.push(`/goals/${result.goalId}`)
    } catch (err: any) {
      console.error('Task creation error:', err)
      // Still redirect to show error on goal page
      // This ensures user always sees progress
      if (err.message?.includes('goalId')) {
        // If we have a goalId somehow, use it
        const match = err.message.match(/goalId: (\w+)/)
        if (match) {
          router.push(`/goals/${match[1]}`)
        }
      }
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="w-full">
      <div className="relative">
        <Textarea
          value={task}
          onChange={(e) => setTask(e.target.value)}
          placeholder="What do you want me to handle?"
          rows={3}
          disabled={loading}
          className="w-full pr-24 text-lg border-2 border-slate-300 focus:border-indigo-500 focus:ring-indigo-500 rounded-xl resize-none"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              handleSubmit(e)
            }
          }}
        />
        <Button
          type="submit"
          disabled={loading || !task.trim()}
          className="absolute right-2 top-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white shadow-lg"
          size="sm"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <>
              <Sparkles className="h-4 w-4 mr-1" />
              Go
              <ArrowRight className="h-4 w-4 ml-1" />
            </>
          )}
        </Button>
      </div>
      <p className="text-xs text-slate-500 mt-2">
        Press Cmd/Ctrl + Enter to submit • I'll break it down and execute it step by step
      </p>
    </form>
  )
}
