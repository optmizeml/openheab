/**
 * Document to Actions Operator
 * Phase 3: Converts documents into real actions
 * 
 * Given a file + goal, produces:
 * - calendar events
 * - emails
 * - tasks
 * - spreadsheet updates
 * 
 * Must request approval if high-risk.
 */

import { createClient } from '@/lib/supabase/server'
import { emitEvent } from './engine'
import { capabilityRegistry } from './capability-registry'
import { CapabilityRunner } from './capability-registry'

export interface DocToActionsResult {
  actions: Array<{
    type: 'calendar' | 'email' | 'task' | 'sheet'
    description: string
    data: Record<string, any>
    riskLevel: 'low' | 'medium' | 'high'
    requiresApproval: boolean
  }>
  extracted: {
    tasks?: Array<{ text: string; dueDate?: string }>
    dates?: Array<{ text: string; date: string }>
    invoices?: Array<{ amount: number; dueDate: string }>
    contacts?: Array<{ name: string; email?: string; phone?: string }>
  }
}

/**
 * Convert document to actions
 */
export async function docToActions(
  goalId: string,
  runId: string,
  userId: string,
  fileId: string,
  goalContext?: {
    intentText?: string
    constraints?: Record<string, any>
  }
): Promise<DocToActionsResult> {
  const supabase = await createClient()

  // Step 1: Extract entities from file
  const extractCapability = capabilityRegistry.get('file.extract_entities')
  if (!extractCapability) {
    throw new Error('file.extract_entities capability not found')
  }

  const runner = new CapabilityRunner(
    { goalId, runId, userId, stepId: 'doc_to_actions_extract' },
    supabase
  )

  const extractResult = await runner.run('file.extract_entities', {
    fileId,
    entityTypes: ['tasks', 'dates', 'invoices', 'contacts'],
  })

  if (!extractResult.success || !extractResult.result) {
    throw new Error(`Failed to extract entities: ${extractResult.error}`)
  }

  const entities = (extractResult.result as any).entities as DocToActionsResult['extracted']

  await emitEvent(runId, goalId, {
    kind: 'info',
    message: `Extracted ${entities.tasks?.length || 0} tasks, ${entities.dates?.length || 0} dates, ${entities.contacts?.length || 0} contacts from document`,
    data: { fileId, entityCounts: {
      tasks: entities.tasks?.length || 0,
      dates: entities.dates?.length || 0,
      invoices: entities.invoices?.length || 0,
      contacts: entities.contacts?.length || 0,
    }},
  })

  // Step 2: Convert entities to actions
  const actions: DocToActionsResult['actions'] = []

  // Convert dates to calendar events
  if (entities.dates && entities.dates.length > 0) {
    for (const dateEntity of entities.dates) {
      const date = new Date(dateEntity.date)
      if (isNaN(date.getTime())) continue

      actions.push({
        type: 'calendar',
        description: `Schedule: ${dateEntity.text}`,
        data: {
          title: dateEntity.text,
          startTime: date.toISOString(),
          endTime: new Date(date.getTime() + 60 * 60 * 1000).toISOString(), // 1 hour default
        },
        riskLevel: 'medium',
        requiresApproval: true, // Calendar events require approval
      })
    }
  }

  // Convert tasks to internal tasks
  if (entities.tasks && entities.tasks.length > 0) {
    for (const taskEntity of entities.tasks) {
      actions.push({
        type: 'task',
        description: `Create task: ${taskEntity.text}`,
        data: {
          title: taskEntity.text,
          dueDate: taskEntity.dueDate,
          priority: 'medium',
        },
        riskLevel: 'low',
        requiresApproval: false,
      })
    }
  }

  // Convert contacts to emails (if goal context suggests outreach)
  if (entities.contacts && entities.contacts.length > 0 && goalContext?.intentText?.toLowerCase().includes('outreach')) {
    for (const contact of entities.contacts) {
      if (contact.email) {
        actions.push({
          type: 'email',
          description: `Send email to ${contact.name || contact.email}`,
          data: {
            to: contact.email,
            subject: goalContext.intentText || 'Hello',
            body: `Hi ${contact.name || 'there'},\n\n[Generated based on goal context]`,
          },
          riskLevel: 'medium',
          requiresApproval: true, // Emails require approval
        })
      }
    }
  }

  // Convert invoices to spreadsheet rows (if applicable)
  if (entities.invoices && entities.invoices.length > 0) {
    actions.push({
      type: 'sheet',
      description: `Add ${entities.invoices.length} invoice${entities.invoices.length !== 1 ? 's' : ''} to spreadsheet`,
      data: {
        rows: entities.invoices.map((inv: { amount: number; dueDate: string }) => [
          inv.amount.toString(),
          inv.dueDate,
        ]),
        headers: ['Amount', 'Due Date'],
      },
      riskLevel: 'low',
      requiresApproval: false,
    })
  }

  // Step 3: Request approval for high-risk actions
  const highRiskActions = actions.filter(a => a.requiresApproval)
  if (highRiskActions.length > 0) {
    await emitEvent(runId, goalId, {
      kind: 'assisted_execute_ready',
      message: `I found ${highRiskActions.length} action${highRiskActions.length !== 1 ? 's' : ''} that need your approval`,
      data: {
        stepId: 'doc_to_actions_approval',
        preview: {
          title: 'Actions from document',
          description: `Found ${actions.length} total actions`,
          actions: highRiskActions.map(a => ({
            type: a.type,
            description: a.description,
            riskLevel: a.riskLevel,
          })),
        },
        riskLevel: 'high',
        actionType: 'document_processing',
      },
    })
  }

  return {
    actions,
    extracted: entities,
  }
}

/**
 * Execute approved actions from document
 */
export async function executeDocActions(
  goalId: string,
  runId: string,
  userId: string,
  approvedActions: Array<{
    type: 'calendar' | 'email' | 'task' | 'sheet'
    data: Record<string, any>
  }>
): Promise<{ executed: number; failed: number }> {
  const supabase = await createClient()
  const runner = new CapabilityRunner(
    { goalId, runId, userId, stepId: 'doc_to_actions_execute' },
    supabase
  )

  let executed = 0
  let failed = 0

  for (const action of approvedActions) {
    try {
      let capabilityId: string
      let input: any

      switch (action.type) {
        case 'calendar':
          capabilityId = 'calendar.create_event'
          input = action.data
          break
        case 'email':
          capabilityId = 'email.send'
          input = action.data
          break
        case 'task':
          capabilityId = 'task.create'
          input = action.data
          break
        case 'sheet':
          // Would need sheet capability
          continue
        default:
          continue
      }

      const result = await runner.run(capabilityId, input)
      if (result.success) {
        executed++
      } else {
        failed++
      }
    } catch (error: any) {
      failed++
      console.error(`Failed to execute action ${action.type}:`, error)
    }
  }

  return { executed, failed }
}
