'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { CheckCircle2, Clock, AlertCircle, PlayCircle, PauseCircle, Mail, Upload, Eye, Circle } from 'lucide-react'
import { ApprovalModal } from './approval-modal'

interface PlanStep {
  id: string
  description: string
  requiredCapabilities: string[]
  executionMode: 'execute' | 'ask_user' | 'simulate' | 'assisted_execute' | 'browser_operator' | 'simulate_with_output'
  dependencies?: string[]
  riskLevel?: 'low' | 'medium' | 'high'
  requiredIntegrations?: string[]
  unblockAction?: string
}

interface ExecutionEvent {
  id: string
  kind: string
  message: string
  data?: any
  created_at: string
}

interface ExecutionQueueProps {
  goalId: string
}

type StepStatus = 'pending' | 'running' | 'completed' | 'simulated' | 'paused' | 'blocked'

interface StepStatusInfo {
  status: StepStatus
  event?: ExecutionEvent
  userAction?: string
  requiredIntegration?: string
}

export function ExecutionQueue({ goalId }: ExecutionQueueProps) {
  const [plan, setPlan] = useState<PlanStep[]>([])
  const [stepStatuses, setStepStatuses] = useState<Map<string, StepStatusInfo>>(new Map())
  const [loading, setLoading] = useState(true)
  const [runId, setRunId] = useState<string | null>(null)
  // Phase 3: Approval modal state
  const [approvalModalOpen, setApprovalModalOpen] = useState(false)
  const [selectedStep, setSelectedStep] = useState<PlanStep | null>(null)
  const [actionPreview, setActionPreview] = useState<any>(null)

  useEffect(() => {
    fetchPlan()
    const interval = setInterval(fetchPlan, 3000) // Poll every 3 seconds
    return () => clearInterval(interval)
  }, [goalId])

  async function fetchPlan() {
    try {
      // Fetch execution plan from run
      const response = await fetch(`/api/goals/${goalId}/run`)
      if (!response.ok) {
        setLoading(false)
        return
      }

      const data = await response.json()
      const steps = data.executionPlan || []
      const fetchedRunId = data.runId

      if (fetchedRunId) {
        setRunId(fetchedRunId)
      }

      if (steps.length > 0) {
        setPlan(steps)
      } else {
        setLoading(false)
        return
      }

      // Fetch recent events to determine step statuses
      const eventsResponse = await fetch(`/api/goals/${goalId}/events?since=${Date.now() - 60000}`)
      if (eventsResponse.ok) {
        const eventsData = await eventsResponse.json()
        const events = eventsData.events || []

        // Build step status map
        const statusMap = new Map<string, StepStatusInfo>()

        for (const step of steps) {
          const stepEvents = events.filter((e: ExecutionEvent) => 
            e.data?.stepId === step.id || 
            e.message?.includes(step.id) ||
            e.message?.includes(step.description)
          )

          let status: StepStatus = 'pending'
          let event: ExecutionEvent | undefined
          let userAction: string | undefined
          let requiredIntegration: string | undefined

          // Check for paused/blocked state
          const pausedEvent = stepEvents.find((e: ExecutionEvent) => 
            e.kind === 'execution_paused' && e.data?.pausedStep === step.id
          )
          if (pausedEvent) {
            status = 'paused'
            event = pausedEvent
            userAction = pausedEvent.data?.userActionRequired
            requiredIntegration = pausedEvent.data?.requiredIntegration
          }

          // Check for integration required
          const integrationEvent = stepEvents.find((e: ExecutionEvent) => 
            e.kind === 'integration_required' && e.data?.stepId === step.id
          )
          if (integrationEvent && status === 'pending') {
            status = 'blocked'
            event = integrationEvent
            requiredIntegration = integrationEvent.data?.integration
            userAction = `Connect ${requiredIntegration}`
          }

          // Check for completion
          const completedEvent = stepEvents.find((e: ExecutionEvent) => 
            e.kind === 'plan_step_completed' && e.data?.stepId === step.id
          )
          if (completedEvent) {
            status = 'completed'
            event = completedEvent
          }

          // Check for simulation
          const simulatedEvent = stepEvents.find((e: ExecutionEvent) => 
            e.kind === 'plan_step_simulated' && e.data?.stepId === step.id
          )
          if (simulatedEvent) {
            status = 'simulated'
            event = simulatedEvent
          }

          // Check for started
          const startedEvent = stepEvents.find((e: ExecutionEvent) => 
            e.kind === 'plan_step_started' && e.data?.stepId === step.id
          )
          if (startedEvent && status === 'pending') {
            status = 'running'
            event = startedEvent
          }

          statusMap.set(step.id, { status, event, userAction, requiredIntegration })
        }

        setStepStatuses(statusMap)
      }

      setLoading(false)
    } catch (error) {
      console.error('Error fetching execution queue:', error)
      setLoading(false)
    }
  }

  async function handleConnectIntegration(integration: string) {
    window.location.href = '/account#integrations'
  }

  async function handleResumeExecution() {
    const response = await fetch(`/api/goals/${goalId}/resume`, {
      method: 'POST',
    })
    if (response.ok) {
      fetchPlan()
    }
  }

  // Phase 3: Handle approval with preview
  async function handleApproveStep(step: PlanStep) {
    // Fetch action preview
    try {
      const response = await fetch(`/api/goals/${goalId}/steps/${step.id}/preview`)
      if (response.ok) {
        const preview = await response.json()
        setActionPreview(preview)
        setSelectedStep(step)
        setApprovalModalOpen(true)
      } else {
        // If preview fails, approve directly
        await approveStepDirectly(step.id)
      }
    } catch (error) {
      console.error('Error fetching preview:', error)
      // Fallback: approve directly
      await approveStepDirectly(step.id)
    }
  }

  async function approveStepDirectly(stepId: string, editedDetails?: Record<string, any>) {
    const response = await fetch(`/api/goals/${goalId}/approve-step`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stepId, editedDetails }),
    })
    if (response.ok) {
      fetchPlan()
    }
  }

  async function handleApprove(editedDetails?: Record<string, any>) {
    if (selectedStep) {
      await approveStepDirectly(selectedStep.id, editedDetails)
      setApprovalModalOpen(false)
      setSelectedStep(null)
      setActionPreview(null)
    }
  }

  async function handleDeny() {
    if (selectedStep) {
      // Emit event that step was denied
      await fetch(`/api/goals/${goalId}/deny-step`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stepId: selectedStep.id }),
      })
      setApprovalModalOpen(false)
      setSelectedStep(null)
      setActionPreview(null)
      fetchPlan()
    }
  }

  if (loading && plan.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-xl font-light">Execution Queue</CardTitle>
          <CardDescription>Loading execution plan...</CardDescription>
        </CardHeader>
      </Card>
    )
  }

  if (plan.length === 0) {
    return null // No plan yet
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl font-light flex items-center gap-2">
          <PlayCircle className="h-5 w-5" /> Execution Queue
        </CardTitle>
        <CardDescription>
          {plan.length} steps in execution plan
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {plan.map((step, index) => {
          const statusInfo = stepStatuses.get(step.id) || { status: 'pending' as StepStatus }
          const { status, userAction, requiredIntegration } = statusInfo

          return (
            <div
              key={step.id}
              className={`flex items-start gap-3 p-3 rounded-lg border ${
                status === 'completed'
                  ? 'bg-green-50 border-green-200'
                  : status === 'running'
                  ? 'bg-blue-50 border-blue-200'
                  : status === 'paused' || status === 'blocked'
                  ? 'bg-yellow-50 border-yellow-200'
                  : status === 'simulated'
                  ? 'bg-gray-50 border-gray-200'
                  : 'bg-white border-gray-200'
              }`}
            >
              <div className="flex-shrink-0 mt-0.5">
                {status === 'completed' ? (
                  <CheckCircle2 className="h-5 w-5 text-green-600" />
                ) : status === 'running' ? (
                  <Clock className="h-5 w-5 text-blue-600 animate-spin" />
                ) : status === 'paused' || status === 'blocked' ? (
                  <AlertCircle className="h-5 w-5 text-yellow-600" />
                ) : status === 'simulated' ? (
                  <CheckCircle2 className="h-5 w-5 text-gray-400" />
                ) : (
                  <div className="h-5 w-5 rounded-full border-2 border-gray-300" />
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <p className="text-sm font-medium text-gray-900">
                        Step {index + 1}: {step.description}
                      </p>
                      {/* STRATEGIC: Risk Labels */}
                      {step.riskLevel && (
                        <span className="text-xs">
                          {step.riskLevel === 'low' ? '🟢' : step.riskLevel === 'medium' ? '🟡' : '🔴'}
                        </span>
                      )}
                    </div>
                    {step.riskLevel && (
                      <p className="text-xs text-slate-600 mb-1">
                        {step.riskLevel === 'low' ? '🟢 Auto' : 
                         step.riskLevel === 'medium' ? '🟡 Approval required' : 
                         '🔴 Explicit confirmation'}
                      </p>
                    )}
                    {status === 'simulated' && (
                      <p className="text-xs text-gray-500 mt-1">(Simulated)</p>
                    )}
                    {status === 'paused' && userAction && (
                      <p className="text-xs text-yellow-700 mt-1">{userAction}</p>
                    )}
                    {status === 'blocked' && requiredIntegration && (
                      <p className="text-xs text-yellow-700 mt-1">
                        Requires: {requiredIntegration}
                      </p>
                    )}
                  </div>
                </div>

                {/* Phase 3: Approve Step Button - With Preview */}
                {(step.unblockAction === 'approve_step' || step.executionMode === 'ask_user' || step.executionMode === 'assisted_execute') && status === 'paused' && (
                  <div className="mt-2">
                    <Button
                      size="sm"
                      variant="default"
                      onClick={() => handleApproveStep(step)}
                      className="text-xs"
                    >
                      <Eye className="h-3 w-3 mr-1" />
                      Review & Approve
                    </Button>
                  </div>
                )}

                {/* Action buttons for blocked/paused steps */}
                {(status === 'blocked' || status === 'paused') && requiredIntegration && (
                  <div className="mt-2">
                    {requiredIntegration === 'gmail' ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleConnectIntegration('gmail')}
                        className="text-xs"
                      >
                        <Mail className="h-3 w-3 mr-1" />
                        Connect Gmail
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleConnectIntegration(requiredIntegration)}
                        className="text-xs"
                      >
                        Connect {requiredIntegration}
                      </Button>
                    )}
                    {status === 'paused' && (
                      <Button
                        size="sm"
                        variant="default"
                        onClick={handleResumeExecution}
                        className="text-xs ml-2"
                      >
                        <PlayCircle className="h-3 w-3 mr-1" />
                        Resume
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </CardContent>

      {/* Phase 3: Approval Modal */}
      {selectedStep && (
        <ApprovalModal
          open={approvalModalOpen}
          onClose={() => {
            setApprovalModalOpen(false)
            setSelectedStep(null)
            setActionPreview(null)
          }}
          stepId={selectedStep.id}
          goalId={goalId}
          preview={actionPreview}
          onApprove={handleApprove}
          onDeny={handleDeny}
        />
      )}
    </Card>
  )
}
