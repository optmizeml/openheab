import { BaseAgent } from './base'
import type { CalendarEvent } from '@/types/database'

export class SchedulerAgent extends BaseAgent {
  getName(): string {
    return 'SchedulerAgent'
  }

  async evaluateMeeting(event: CalendarEvent): Promise<'accept' | 'reject' | 'reschedule'> {
    const identity = this.context.identity
    
    // Check focus blocks
    const eventStart = new Date(event.start_time)
    const eventEnd = new Date(event.end_time)
    const eventDay = eventStart.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase()

    for (const block of identity.focus_blocks || []) {
      const blockDays = block.days || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']
      
      if (!blockDays.includes(eventDay)) continue

      const [blockStartHour, blockStartMin] = block.start.split(':').map(Number)
      const [blockEndHour, blockEndMin] = block.end.split(':').map(Number)
      const blockStart = new Date(eventStart)
      blockStart.setHours(blockStartHour, blockStartMin, 0, 0)
      const blockEnd = new Date(eventStart)
      blockEnd.setHours(blockEndHour, blockEndMin, 0, 0)

      // Check if event overlaps with focus block
      if (eventStart < blockEnd && eventEnd > blockStart) {
        await this.logAction(
          'meeting_rejected',
          `Rejected meeting "${event.title}" - conflicts with protected focus block`,
          { eventId: event.id },
          { decision: 'reject', reason: 'focus_block_conflict' },
          'calendar_event',
          event.id
        )

        return 'reject'
      }
    }

    // Check working hours
    const workingHours = identity.working_hours
    const eventHour = eventStart.getHours()
    const [workStartHour] = workingHours.start.split(':').map(Number)
    const [workEndHour] = workingHours.end.split(':').map(Number)

    if (eventHour < workStartHour || eventHour >= workEndHour) {
      await this.logAction(
        'meeting_rejected',
        `Rejected meeting "${event.title}" - outside working hours`,
        { eventId: event.id },
        { decision: 'reject', reason: 'outside_working_hours' },
        'calendar_event',
        event.id
      )

      return 'reject'
    }

    // Use AI to evaluate meeting importance
    const systemPrompt = `You are a calendar management agent. Evaluate meeting requests based on user priorities and boundaries.
Accept meetings that align with priorities and are necessary.
Reject meetings that are low priority or unnecessary.
Reschedule only if the meeting is important but timing conflicts with higher priorities.`

    const priorities = identity.priorities.join(', ')
    const userPrompt = `Evaluate this meeting request:

Title: ${event.title}
Description: ${event.description || '(no description)'}
Time: ${event.start_time}
Attendees: ${event.attendees.map(a => a.email).join(', ')}

User priorities: ${priorities}
Working hours: ${workingHours.start} - ${workingHours.end}

Should I accept, reject, or reschedule? Respond with ONE word.`

    const decision = (await this.generateResponse(systemPrompt, userPrompt)).trim().toLowerCase().split(' ')[0] as 'accept' | 'reject' | 'reschedule'

    const reason = decision === 'reject' 
      ? `Meeting does not align with current priorities: ${priorities}`
      : decision === 'reschedule'
      ? 'Meeting is important but timing conflicts with higher priorities'
      : `Meeting aligns with priorities and is within working hours`

    await this.logAction(
      `meeting_${decision}ed`,
      `${decision === 'accept' ? 'Accepted' : decision === 'reject' ? 'Rejected' : 'Rescheduled'} meeting "${event.title}": ${reason}`,
      { eventId: event.id },
      { decision, reason },
      'calendar_event',
      event.id
    )

    return decision
  }

  async checkOverload(date: Date): Promise<boolean> {
    const { data: events } = await this.supabase
      .from('calendar_events')
      .select('start_time, end_time')
      .eq('user_id', this.context.userId)
      .gte('start_time', date.toISOString().split('T')[0])
      .lt('start_time', new Date(date.getTime() + 24 * 60 * 60 * 1000).toISOString().split('T')[0])
      .eq('status', 'accepted')

    if (!events) return false

    // Calculate total meeting hours
    let totalMinutes = 0
    for (const event of events) {
      const start = new Date(event.start_time)
      const end = new Date(event.end_time)
      totalMinutes += (end.getTime() - start.getTime()) / (1000 * 60)
    }

    // Consider overloaded if > 6 hours of meetings
    return totalMinutes > 360
  }
}
