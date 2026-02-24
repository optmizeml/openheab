/**
 * Task Capabilities
 * Phase 5: Lightweight Task Spine
 * 
 * Internal task management:
 * - create_task
 * - complete_task
 * - snooze_task
 * - list_open_tasks
 */

import { z } from 'zod'
import { defineCapability, CapabilityExecutionContext, ActionPreview, CanExecuteResult, AuditEntry } from '../capability-registry'
import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '../engine'

// Task Create
export const taskCreate = defineCapability({
  id: 'task.create',
  description: 'Create an internal task',
  inputSchema: z.object({
    title: z.string(),
    description: z.string().optional(),
    dueDate: z.string().optional(), // ISO datetime
    priority: z.enum(['low', 'medium', 'high']).optional(),
  }),
  outputSchema: z.object({
    taskId: z.string(),
    created: z.boolean(),
  }),
  riskLevel: 'low',
  
  async canExecute() {
    return { allowed: true } // Always available (internal)
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Create task: ${input.title}`,
      description: input.dueDate ? `Due: ${new Date(input.dueDate).toLocaleDateString()}` : 'No due date',
      riskLevel: 'low',
      actionType: 'task',
      editable: true,
    }
  },

  async execute(context, input) {
    const supabase = await createClient()

    const { data, error } = await supabase
      .from('tasks')
      .insert({
        user_id: context.userId,
        goal_id: context.goalId,
        title: input.title,
        description: input.description,
        due_date: input.dueDate,
        priority: input.priority || 'medium',
        status: 'open',
        created_at: new Date().toISOString(),
      })
      .select('id')
      .single()

    if (error) {
      throw new Error(`Failed to create task: ${error.message}`)
    }

    await emitEvent(context.runId, context.goalId, {
      kind: 'plan_step_completed',
      message: `Task created: ${input.title}`,
      data: { stepId: context.stepId, taskId: data.id },
    })

    return {
      taskId: data.id,
      created: true,
    }
  },

  idempotencyKey(context, input) {
    return `task_create_${input.title}_${input.dueDate || 'no_due'}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'task.create',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        title: input.title,
        priority: input.priority,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// Task Complete
export const taskComplete = defineCapability({
  id: 'task.complete',
  description: 'Mark task as complete',
  inputSchema: z.object({
    taskId: z.string(),
  }),
  outputSchema: z.object({
    taskId: z.string(),
    completed: z.boolean(),
  }),
  riskLevel: 'low',
  
  async canExecute() {
    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Complete task: ${input.taskId}`,
      description: 'Mark as done',
      riskLevel: 'low',
      actionType: 'task',
    }
  },

  async execute(context, input) {
    const supabase = await createClient()

    const { error } = await supabase
      .from('tasks')
      .update({
        status: 'completed',
        completed_at: new Date().toISOString(),
      })
      .eq('id', input.taskId)
      .eq('user_id', context.userId)

    if (error) {
      throw new Error(`Failed to complete task: ${error.message}`)
    }

    await emitEvent(context.runId, context.goalId, {
      kind: 'plan_step_completed',
      message: `Task completed: ${input.taskId}`,
      data: { stepId: context.stepId, taskId: input.taskId },
    })

    return {
      taskId: input.taskId,
      completed: true,
    }
  },

  idempotencyKey(context, input) {
    return `task_complete_${input.taskId}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'task.complete',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        taskId: input.taskId,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// Task Snooze
export const taskSnooze = defineCapability({
  id: 'task.snooze',
  description: 'Snooze a task',
  inputSchema: z.object({
    taskId: z.string(),
    until: z.string(), // ISO datetime
  }),
  outputSchema: z.object({
    taskId: z.string(),
    snoozed: z.boolean(),
  }),
  riskLevel: 'low',
  
  async canExecute() {
    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Snooze task until ${new Date(input.until).toLocaleDateString()}`,
      description: `Task: ${input.taskId}`,
      riskLevel: 'low',
      actionType: 'task',
    }
  },

  async execute(context, input) {
    const supabase = await createClient()

    const { error } = await supabase
      .from('tasks')
      .update({
        snoozed_until: input.until,
        status: 'snoozed',
      })
      .eq('id', input.taskId)
      .eq('user_id', context.userId)

    if (error) {
      throw new Error(`Failed to snooze task: ${error.message}`)
    }

    await emitEvent(context.runId, context.goalId, {
      kind: 'plan_step_completed',
      message: `Task snoozed until ${new Date(input.until).toLocaleDateString()}`,
      data: { stepId: context.stepId, taskId: input.taskId },
    })

    return {
      taskId: input.taskId,
      snoozed: true,
    }
  },

  idempotencyKey(context, input) {
    return `task_snooze_${input.taskId}_${input.until}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'task.snooze',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        taskId: input.taskId,
        until: input.until,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// Task List Open
export const taskListOpen = defineCapability({
  id: 'task.list_open',
  description: 'List open tasks',
  inputSchema: z.object({
    limit: z.number().optional(),
    priority: z.enum(['low', 'medium', 'high']).optional(),
  }),
  outputSchema: z.object({
    tasks: z.array(z.object({
      taskId: z.string(),
      title: z.string(),
      dueDate: z.string().optional(),
      priority: z.string().optional(),
    })),
    count: z.number(),
  }),
  riskLevel: 'low',
  
  async canExecute() {
    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `List open tasks`,
      description: input.priority ? `Priority: ${input.priority}` : 'All priorities',
      riskLevel: 'low',
      actionType: 'task',
    }
  },

  async execute(context, input) {
    const supabase = await createClient()

    let query = supabase
      .from('tasks')
      .select('id, title, due_date, priority')
      .eq('user_id', context.userId)
      .eq('status', 'open')
      .order('due_date', { ascending: true, nullsFirst: false })
      .limit(input.limit || 50)

    if (input.priority) {
      query = query.eq('priority', input.priority)
    }

    const { data, error } = await query

    if (error) {
      throw new Error(`Failed to list tasks: ${error.message}`)
    }

    return {
      tasks: (data || []).map(task => ({
        taskId: task.id,
        title: task.title,
        dueDate: task.due_date || undefined,
        priority: task.priority || undefined,
      })),
      count: data?.length || 0,
    }
  },

  idempotencyKey(context, input) {
    return `task_list_open_${input.priority || 'all'}_${input.limit || 50}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'task.list_open',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        priority: input.priority,
        limit: input.limit,
      },
      result: output ? {
        count: output.count,
      } : undefined,
      error,
      riskLevel: 'low',
    }
  },
})
