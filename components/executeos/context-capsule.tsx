'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { ChevronDown, ChevronUp, Settings } from 'lucide-react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'

interface ContextCapsuleProps {
  userId: string
  activeGoalId?: string
}

export function ContextCapsule({ userId, activeGoalId }: ContextCapsuleProps) {
  const [expanded, setExpanded] = useState(false)
  const [context, setContext] = useState<{
    primaryIntent?: string
    constraints?: {
      risk?: string
      budget?: string
      speed?: string
    }
    integrations?: {
      gmail: boolean
      calendly: boolean
      browser: boolean
    }
    escalationStyle?: string
  } | null>(null)

  useEffect(() => {
    const loadContext = async () => {
      try {
        // Get active goal if available
        if (activeGoalId) {
          // Fetch goal from /api/goals/[id] endpoint
          const goalResponse = await fetch(`/api/goals/${activeGoalId}`)
          if (goalResponse.ok) {
            const goalData = await goalResponse.json()
            const goal = goalData.goal
            
            if (goal) {
              const inputJson = typeof goal.input_json === 'string' 
                ? JSON.parse(goal.input_json) 
                : goal.input_json || {}
              
              setContext({
                primaryIntent: goal.intent_text || goal.type,
                constraints: {
                  risk: inputJson.riskTolerance || 'normal',
                  budget: inputJson.budget || 'none',
                  speed: inputJson.speed || 'normal',
                },
                integrations: {
                  gmail: false, // TODO: Check actual integration status
                  calendly: false,
                  browser: false,
                },
                escalationStyle: 'Normal',
              })
            }
          }
        } else {
          // No active goal - show default context
          setContext({
            primaryIntent: undefined,
            constraints: {
              risk: 'normal',
              budget: 'none',
              speed: 'normal',
            },
            integrations: {
              gmail: false,
              calendly: false,
              browser: false,
            },
            escalationStyle: 'Normal',
          })
        }
      } catch (error) {
        console.error('Failed to load context:', error)
      }
    }

    loadContext()
  }, [userId, activeGoalId])

  if (!context) return null

  return (
    <Collapsible open={expanded} onOpenChange={setExpanded}>
      <Card className="mb-4 border-slate-200 bg-slate-50/50">
        <CollapsibleTrigger asChild>
          <CardContent className="p-3 cursor-pointer hover:bg-slate-100/50 transition-colors">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Settings className="h-4 w-4 text-slate-500" />
                <span className="text-sm font-medium text-slate-700">Context</span>
              </div>
              {expanded ? (
                <ChevronUp className="h-4 w-4 text-slate-500" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-500" />
              )}
            </div>
          </CardContent>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="pt-0 pb-3 space-y-2 text-sm">
            {context.primaryIntent && (
              <div>
                <span className="text-slate-600">I understand you're trying to: </span>
                <span className="font-medium text-slate-900">{context.primaryIntent}</span>
              </div>
            )}
            <div>
              <span className="text-slate-600">Constraints: </span>
              <span className="text-slate-900">
                Risk: {context.constraints?.risk || 'normal'}, 
                Budget: {context.constraints?.budget || 'none'}, 
                Speed: {context.constraints?.speed || 'normal'}
              </span>
            </div>
            <div>
              <span className="text-slate-600">Connected: </span>
              <span className="text-slate-900">
                Gmail {context.integrations?.gmail ? '✅' : '⛔'} / 
                Calendar {context.integrations?.calendly ? '✅' : '⛔'} / 
                Browser {context.integrations?.browser ? '✅' : '⛔'}
              </span>
            </div>
            <div>
              <span className="text-slate-600">Escalation style: </span>
              <span className="text-slate-900">{context.escalationStyle || 'Normal'}</span>
            </div>
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  )
}
