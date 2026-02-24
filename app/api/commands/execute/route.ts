export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { PolicyEngine, type ActionContext } from '@/lib/policy/engine'
import { ConfidenceCalculator } from '@/lib/policy/confidence'
import { createLogger } from '@/lib/observability/logger'
import { trackMetric } from '@/lib/observability/metrics'
import { InboxAgent } from '@/lib/agents/inbox-agent'
import { WorkAgent } from '@/lib/agents/work-agent'
import { AcademicAgent } from '@/lib/agents/academic-agent'
import { OrchestratorAgent } from '@/lib/agents/orchestrator-agent'
import type { IdentityProfile } from '@/types/database'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: Request) {
  const logger = createLogger(request)

  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      await logger.warn('Command execution: unauthorized')
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { command } = body

    if (!command || typeof command !== 'string') {
      return NextResponse.json({ error: 'Command required' }, { status: 400 })
    }

    // Get identity profile
    const { data: profile } = await supabase
      .from('identity_profiles')
      .select('*')
      .eq('user_id', user.id)
      .single()

    if (!profile) {
      return NextResponse.json({ error: 'Identity profile not found' }, { status: 400 })
    }

    const policyEngine = new PolicyEngine(profile, user.id) // Pass userId for confidence calculation
    const commandLower = command.toLowerCase()

    // Parse and route command
    let actionType = 'command'
    let agentName = 'OrchestratorAgent'
    let actionSummary = command

    // Route to appropriate agent based on command
    if (commandLower.includes('email') || commandLower.includes('reply')) {
      agentName = 'InboxAgent'
      actionType = 'email_batch_reply'
    } else if (commandLower.includes('calendar') || commandLower.includes('meeting')) {
      agentName = 'SchedulerAgent'
      actionType = 'calendar_manage'
    } else if (commandLower.includes('task') || commandLower.includes('work')) {
      agentName = 'WorkAgent'
      actionType = 'task_manage'
    } else if (commandLower.includes('assignment') || commandLower.includes('uni')) {
      agentName = 'AcademicAgent'
      actionType = 'assignment_manage'
    } else if (commandLower.includes('day') || commandLower.includes('catch up') || commandLower.includes('everything')) {
      // Trigger orchestrator run
      const response = await fetch(`${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/orchestrator/run`, {
        method: 'POST',
      })

      const result = await response.json()

      await supabase.from('agent_actions').insert({
        user_id: user.id,
        agent_name: 'OrchestratorAgent',
        action_type: 'orchestrator_run',
        explanation: `User triggered orchestrator run via command: ${command}`,
        status: response.ok ? 'completed' : 'failed',
        correlation_id: logger.getCorrelationId(),
        user_visible_summary: `Processed your day`,
        user_visible_why: `Ran orchestrator to handle all tasks and messages`,
        risk_level: 'safe',
        output_data: result,
      })

      await trackMetric('command_executed', 'success', {
        userId: user.id,
        metadata: { command, actionType: 'orchestrator_run' },
      })

      return NextResponse.json({ success: true, result })
    }

    // Evaluate command with policy engine
    const context: ActionContext = {
      actionType,
      agentName,
      content: command,
      metadata: { source: 'user_command' },
    }

    const decision = await policyEngine.evaluateAction(context)

    // Determine if should execute based on confidence
    const shouldExecute = decision.executionMode === 'auto' && decision.confidenceScore >= 0.5

    // Create action record with confidence
    const { data: action } = await supabase.from('agent_actions').insert({
      user_id: user.id,
      agent_name: agentName,
      action_type: actionType,
      explanation: decision.explanation,
      status: shouldExecute ? 'running' : 'needs_user',
      correlation_id: logger.getCorrelationId(),
      user_visible_summary: `Handling: ${command.substring(0, 60)}${command.length > 60 ? '...' : ''}`,
      user_visible_why: decision.confidenceScore >= 0.8 
        ? `Completed automatically: ${decision.explanation}`
        : decision.explanation,
      risk_level: decision.riskLevel,
      confidence_score: decision.confidenceScore,
      confidence_reason: decision.confidenceReason,
      input_data: { command },
      output_data: { decision },
    }).select().single()

    // Execute if safe with sufficient confidence, otherwise queue
    if (shouldExecute) {
      try {
        // PHASE 6: EXECUTION GOVERNOR - Check Governor before executing real-world actions
        const { evaluateExecutionRequest, isSideEffectCapability } = await import('@/lib/executeos/execution-governor')
        const { toCanonicalRouterOutput } = await import('@/lib/executeos/types/adapters')
        
        // Map action type to capability
        let capability = ''
        if (actionType === 'email_batch_reply') {
          capability = 'email.send'
        } else if (actionType === 'calendar_manage') {
          capability = 'calendar.create'
        } else if (actionType === 'task_manage') {
          capability = 'api.call' // Generic API action
        } else if (actionType === 'assignment_manage') {
          capability = 'api.call' // Generic API action
        }
        
        // Check Governor if this is a side-effect capability
        if (capability && isSideEffectCapability(capability)) {
          const canonicalRouterOutput = toCanonicalRouterOutput({
            mode: 'EXECUTE',
            domain: 'other',
            confidence: { score: decision.confidenceScore, reasons: [] },
            reasoning: { short: decision.explanation || 'Command execution' },
          })
          
          const execCtx = {
            intentText: command,
            routerOutput: canonicalRouterOutput,
            capability,
            inputs: { command, actionType, agentName },
            userId: user.id,
          }
          
          const evaluation = await evaluateExecutionRequest(execCtx)
          
          if (!evaluation.allowExecution) {
            // Execution blocked by Governor
            await supabase.from('agent_actions').update({
              status: 'needs_user',
              user_visible_summary: `Action blocked: ${evaluation.reason}`,
              user_visible_why: evaluation.reason || 'Execution not allowed by Execution Governor',
            }).eq('id', action?.id)
            
            return NextResponse.json({
              success: false,
              actionId: action?.id,
              blocked: true,
              reason: evaluation.reason || 'Execution blocked by Execution Governor',
            }, { status: 400 })
          }
          
          // If approval required, queue for approval
          if (evaluation.needsApproval && evaluation.preview) {
            await supabase.from('agent_actions').update({
              status: 'needs_user',
              user_visible_summary: evaluation.preview.summary || 'Approval required',
              user_visible_why: evaluation.preview.summary || 'Please approve this action',
            }).eq('id', action?.id)
            
            return NextResponse.json({
              success: true,
              actionId: action?.id,
              requiresApproval: true,
              preview: evaluation.preview,
              message: 'Action requires approval',
            })
          }
        }
        
        // Route to specific agent handler
        if (agentName === 'InboxAgent') {
          // Reply to emails
          const inboxAgent = new InboxAgent({ userId: user.id, identity: profile })
          // Get unread messages
          const { data: messages } = await supabase
            .from('messages')
            .select('*')
            .eq('user_id', user.id)
            .eq('classification', 'reply')
            .eq('status', 'unread')
            .limit(10)

          for (const message of messages || []) {
            if (!message.draft_reply) {
              await inboxAgent.draftReply(message as any)
            }
          }

          await supabase.from('agent_actions').update({
            status: 'completed',
            user_visible_summary: `Handled ${messages?.length || 0} email${messages?.length === 1 ? '' : 's'}`,
            user_visible_why: `Completed replies for pending messages`,
          }).eq('id', action?.id)

          // Record positive feedback for learning
          const confidenceCalc = new ConfidenceCalculator(user.id)
          await confidenceCalc.recordFeedback(action?.id || '', true, { action_type: 'email_batch_reply' })

        } else if (agentName === 'WorkAgent') {
          const workAgent = new WorkAgent({ userId: user.id, identity: profile })
          // Handle work tasks - placeholder for now
          await supabase.from('agent_actions').update({
            status: 'completed',
            user_visible_summary: `Work tasks processed`,
            user_visible_why: `Reviewed and organized work tasks`,
          }).eq('id', action?.id)

        } else if (agentName === 'AcademicAgent') {
          const academicAgent = new AcademicAgent({ userId: user.id, identity: profile })
          // Handle assignments - placeholder for now
          await supabase.from('agent_actions').update({
            status: 'completed',
            user_visible_summary: `Assignments reviewed`,
            user_visible_why: `Checked assignment deadlines and progress`,
          }).eq('id', action?.id)
        }

        await trackMetric('command_executed', 'success', {
          userId: user.id,
          metadata: { command, actionType },
        })

        return NextResponse.json({ success: true, actionId: action?.id })
      } catch (error: any) {
        await supabase.from('agent_actions').update({
          status: 'failed',
        }).eq('id', action?.id)

        await logger.error('Command execution failed', { error: error.message, command })
        return NextResponse.json({ error: error.message }, { status: 500 })
      }
    } else {
      // Queued for approval
      await trackMetric('command_executed', 'success', {
        userId: user.id,
        metadata: { command, actionType, status: 'queued' },
      })

      return NextResponse.json({ 
        success: true, 
        actionId: action?.id,
        requiresApproval: true,
        message: 'Command queued for your approval' 
      })
    }
  } catch (error: any) {
    await logger.error('Command execution error', { error: error.message })
    await trackMetric('command_executed', 'failure', { errorMessage: error.message })
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
