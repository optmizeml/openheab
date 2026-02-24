import { BaseAgent } from './base'
import type { DailyPlan, Task } from '@/types/database'
import { InboxAgent } from './inbox-agent'
import { SchedulerAgent } from './scheduler-agent'
import { WorkAgent } from './work-agent'
import { AcademicAgent } from './academic-agent'

export class OrchestratorAgent extends BaseAgent {
  getName(): string {
    return 'OrchestratorAgent'
  }

  private getInboxAgent(): InboxAgent {
    return new InboxAgent(this.context)
  }

  private getSchedulerAgent(): SchedulerAgent {
    return new SchedulerAgent(this.context)
  }

  private getWorkAgent(): WorkAgent {
    return new WorkAgent(this.context)
  }

  private getAcademicAgent(): AcademicAgent {
    return new AcademicAgent(this.context)
  }

  async generateDailyPlan(date: Date): Promise<DailyPlan> {
    const dateStr = date.toISOString().split('T')[0]

    // Get pending tasks
    const { data: tasks } = await this.supabase
      .from('tasks')
      .select('id, title, priority, estimated_hours, due_date')
      .eq('user_id', this.context.userId)
      .in('status', ['pending', 'in_progress'])
      .order('priority', { ascending: false })
      .order('due_date', { ascending: true })

    // Get calendar events
    const { data: events } = await this.supabase
      .from('calendar_events')
      .select('id, title, start_time, end_time')
      .eq('user_id', this.context.userId)
      .gte('start_time', dateStr)
      .lt('start_time', new Date(date.getTime() + 24 * 60 * 60 * 1000).toISOString().split('T')[0])
      .eq('status', 'accepted')
      .order('start_time', { ascending: true })

    // Get assignments due soon
    const { data: assignments } = await this.supabase
      .from('assignments')
      .select('id, title, deadline, status')
      .eq('user_id', this.context.userId)
      .in('status', ['pending', 'planning', 'drafting'])
      .gte('deadline', dateStr)
      .order('deadline', { ascending: true })
      .limit(5)

    // Generate plan using AI
    const systemPrompt = `You are a daily planning agent. Create a realistic daily plan that:
- Prioritizes tasks based on urgency and importance
- Allocates appropriate time blocks
- Protects focus blocks
- Includes meetings and deadlines
- Automatically drops low-priority items if overloaded

Be decisive. Execution > planning.`

    const tasksStr = tasks?.map(t => `- ${t.title} (${t.priority}, ${t.estimated_hours || '?'}h)`).join('\n') || 'None'
    const meetingsStr = events?.map(e => `- ${e.title} at ${new Date(e.start_time).toLocaleTimeString()}`).join('\n') || 'None'
    const assignmentsStr = assignments?.map(a => `- ${a.title} (due ${new Date(a.deadline).toLocaleDateString()})`).join('\n') || 'None'
    const prioritiesStr = this.context.identity.priorities.join(', ')

    const userPrompt = `Create today's plan:

Date: ${dateStr}
User priorities: ${prioritiesStr}
Working hours: ${this.context.identity.working_hours.start} - ${this.context.identity.working_hours.end}

Tasks:
${tasksStr}

Meetings:
${meetingsStr}

Assignments:
${assignmentsStr}

Create a realistic plan. If overloaded, drop low-priority tasks. Return JSON with: tasks (array of {id, priority}), focus_blocks, meetings (array of {id, time}), dropped_items (array of {type, title, reason}).`

    const response = await this.generateResponse(systemPrompt, userPrompt)

    try {
      const jsonMatch = response.match(/\{[\s\S]*\}/)
      const planData = jsonMatch ? JSON.parse(jsonMatch[0]) : {
        tasks: tasks?.slice(0, 10).map(t => ({ id: t.id, priority: t.priority })) || [],
        focus_blocks: this.context.identity.focus_blocks || [],
        meetings: events?.map(e => ({ id: e.id, time: e.start_time })) || [],
        dropped_items: [],
      }

      // Upsert daily plan
      const { data: existingPlan } = await this.supabase
        .from('daily_plans')
        .select('id')
        .eq('user_id', this.context.userId)
        .eq('plan_date', dateStr)
        .single()

      const planRecord = {
        user_id: this.context.userId,
        plan_date: dateStr,
        tasks: planData.tasks,
        focus_blocks: planData.focus_blocks || this.context.identity.focus_blocks || [],
        meetings: planData.meetings || events?.map(e => ({ id: e.id, title: e.title, time: e.start_time })) || [],
        dropped_items: planData.dropped_items || [],
        status: 'active' as const,
      }

      const { data: plan, error } = existingPlan
        ? await this.supabase
            .from('daily_plans')
            .update(planRecord)
            .eq('id', existingPlan.id)
            .select()
            .single()
        : await this.supabase
            .from('daily_plans')
            .insert(planRecord)
            .select()
            .single()

      if (error || !plan) {
        throw new Error(`Failed to create daily plan: ${error?.message}`)
      }

      // Mark dropped tasks
      if (planData.dropped_items) {
        for (const item of planData.dropped_items) {
          if (item.type === 'task') {
            await this.supabase
              .from('tasks')
              .update({ status: 'dropped' })
              .eq('id', item.id)
          }
        }
      }

      await this.logAction(
        'daily_plan_generated',
        `Generated daily plan for ${dateStr} with ${planData.tasks?.length || 0} tasks`,
        { date: dateStr },
        { plan: planData },
        'daily_plan',
        plan.id
      )

      return plan as DailyPlan
    } catch (error) {
      console.error('Failed to parse daily plan:', error)
      // Fallback plan
      const fallbackPlan = {
        tasks: tasks?.slice(0, 10).map(t => ({ id: t.id, title: t.title, priority: t.priority })) || [],
        focus_blocks: this.context.identity.focus_blocks || [],
        meetings: events?.map(e => ({ id: e.id, title: e.title, time: e.start_time })) || [],
        dropped_items: [],
      }

      const { data: plan } = await this.supabase
        .from('daily_plans')
        .upsert({
          user_id: this.context.userId,
          plan_date: dateStr,
          ...fallbackPlan,
          status: 'active',
        }, {
          onConflict: 'user_id,plan_date',
        })
        .select()
        .single()

      return plan as DailyPlan
    }
  }

  async rebalanceDay(date: Date): Promise<void> {
    const dateStr = date.toISOString().split('T')[0]

    // Get current plan
    const { data: plan } = await this.supabase
      .from('daily_plans')
      .select('*')
      .eq('user_id', this.context.userId)
      .eq('plan_date', dateStr)
      .single()

    if (!plan) {
      await this.generateDailyPlan(date)
      return
    }

    // Check if overloaded
    const schedulerAgent = this.getSchedulerAgent()
    const isOverloaded = await schedulerAgent.checkOverload(date)

    if (isOverloaded) {
      // Drop low-priority tasks
      const { data: lowPriorityTasks } = await this.supabase
        .from('tasks')
        .select('id, title')
        .eq('user_id', this.context.userId)
        .eq('priority', 'low')
        .in('status', ['pending', 'in_progress'])
        .limit(3)

      if (lowPriorityTasks && lowPriorityTasks.length > 0) {
        for (const task of lowPriorityTasks) {
          await this.supabase
            .from('tasks')
            .update({ status: 'dropped' })
            .eq('id', task.id)
        }

        const droppedItems = lowPriorityTasks.map(t => ({
          type: 'task',
          id: t.id,
          title: t.title,
          reason: 'Day overloaded, dropping low-priority tasks',
        }))

        await this.supabase
          .from('daily_plans')
          .update({
            dropped_items: [...(plan.dropped_items || []), ...droppedItems],
          })
          .eq('id', plan.id)

        await this.logAction(
          'day_rebalanced',
          `Rebalanced day: dropped ${lowPriorityTasks.length} low-priority tasks due to overload`,
          { date: dateStr },
          { droppedItems },
          'daily_plan',
          plan.id
        )
      }
    }
  }
}
