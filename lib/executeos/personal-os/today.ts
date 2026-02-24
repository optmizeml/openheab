/**
 * Personal OS - Today / This Week
 * 
 * PHASE 22 — PERSONAL OS UNIFICATION
 * 
 * Unified "Today / This Week" chat command:
 * - commitments + calendar + tasks + follow-through
 * - Meeting prep packets + follow-up drafts
 */

import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'
// Note: getCommitmentsForDateRange would be implemented in personal-os.ts
// For now, we'll implement a simple version here
async function getCommitmentsForDateRange(
  userId: string,
  startDate: string,
  endDate: string
): Promise<Commitment[]> {
  const supabase = await createClient()

  try {
    const { data: commitments } = await supabase
      .from('personal_commitments')
      .select('*')
      .eq('user_id', userId)
      .gte('due_date', startDate)
      .lte('due_date', endDate)
      .order('due_date', { ascending: true })

    if (!commitments) {
      return []
    }

    return commitments.map(c => ({
      id: c.id,
      userId: c.user_id,
      title: c.title,
      description: c.description,
      dueDate: c.due_date,
      status: c.status,
      priority: c.priority,
      createdAt: c.created_at,
    }))
  } catch (error) {
    console.warn('Failed to get commitments:', error)
    return []
  }
}

export interface TodaySummary {
  date: string
  commitments: Commitment[]
  calendarEvents: CalendarEvent[]
  tasks: Task[]
  followThroughs: FollowThrough[]
  meetingPreps: MeetingPrep[]
  summary: string
  priorities: string[]
}

export interface ThisWeekSummary {
  startDate: string
  endDate: string
  commitments: Commitment[]
  calendarEvents: CalendarEvent[]
  tasks: Task[]
  followThroughs: FollowThrough[]
  summary: string
  weeklyGoals: string[]
}

export interface Commitment {
  id: string
  userId: string
  title: string
  description?: string
  dueDate?: string
  status: 'pending' | 'in_progress' | 'completed' | 'overdue'
  priority?: 'low' | 'medium' | 'high'
  createdAt: string
}

export interface CalendarEvent {
  id: string
  userId: string
  title: string
  startTime: string
  endTime: string
  location?: string
  attendees?: string[]
  description?: string
  meetingPrepId?: string
  followUpDraftId?: string
}

export interface Task {
  id: string
  userId: string
  title: string
  description?: string
  dueDate?: string
  status: 'pending' | 'in_progress' | 'completed'
  priority?: 'low' | 'medium' | 'high'
  source?: string // Where task came from (commitment, email, meeting, etc.)
}

export interface FollowThrough {
  id: string
  userId: string
  title: string
  description?: string
  dueDate?: string
  status: 'pending' | 'completed'
  relatedTo?: string // Related commitment, task, or event ID
}

export interface MeetingPrep {
  id: string
  userId: string
  eventId: string
  agenda?: string
  talkingPoints?: string[]
  questions?: string[]
  context?: string
  createdAt: string
}

export interface FollowUpDraft {
  id: string
  userId: string
  eventId: string
  draft: string
  recipients?: string[]
  createdAt: string
}

/**
 * Get today's summary
 */
export async function getTodaySummary(userId: string): Promise<TodaySummary> {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const tomorrow = new Date(today)
  tomorrow.setDate(tomorrow.getDate() + 1)

  const todayStr = today.toISOString().split('T')[0]
  const tomorrowStr = tomorrow.toISOString().split('T')[0]

  // Get commitments for today
  const commitments = await getCommitmentsForDateRange(userId, todayStr, tomorrowStr)

  // Get calendar events for today
  const calendarEvents = await getCalendarEventsForDate(userId, todayStr)

  // Get tasks for today
  const tasks = await getTasksForDate(userId, todayStr)

  // Get follow-throughs due today
  const followThroughs = await getFollowThroughsForDate(userId, todayStr)

  // Get meeting preps for today's meetings
  const meetingPreps = await getMeetingPrepsForEvents(
    userId,
    calendarEvents.map(e => e.id)
  )

  // Generate summary
  const summary = await generateTodaySummary(
    commitments,
    calendarEvents,
    tasks,
    followThroughs,
    meetingPreps
  )

  // Extract priorities
  const priorities = extractPriorities(commitments, tasks, calendarEvents)

  return {
    date: todayStr,
    commitments,
    calendarEvents,
    tasks,
    followThroughs,
    meetingPreps,
    summary,
    priorities,
  }
}

/**
 * Get this week's summary
 */
export async function getThisWeekSummary(userId: string): Promise<ThisWeekSummary> {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const startOfWeek = new Date(today)
  startOfWeek.setDate(today.getDate() - today.getDay()) // Sunday
  const endOfWeek = new Date(startOfWeek)
  endOfWeek.setDate(startOfWeek.getDate() + 6) // Saturday

  const startStr = startOfWeek.toISOString().split('T')[0]
  const endStr = endOfWeek.toISOString().split('T')[0]

  // Get commitments for week
  const commitments = await getCommitmentsForDateRange(userId, startStr, endStr)

  // Get calendar events for week
  const calendarEvents = await getCalendarEventsForDateRange(userId, startStr, endStr)

  // Get tasks for week
  const tasks = await getTasksForDateRange(userId, startStr, endStr)

  // Get follow-throughs for week
  const followThroughs = await getFollowThroughsForDateRange(userId, startStr, endStr)

  // Generate summary
  const summary = await generateWeekSummary(
    commitments,
    calendarEvents,
    tasks,
    followThroughs
  )

  // Extract weekly goals
  const weeklyGoals = extractWeeklyGoals(commitments, tasks)

  return {
    startDate: startStr,
    endDate: endStr,
    commitments,
    calendarEvents,
    tasks,
    followThroughs,
    summary,
    weeklyGoals,
  }
}

/**
 * Get calendar events for date
 */
async function getCalendarEventsForDate(
  userId: string,
  date: string
): Promise<CalendarEvent[]> {
  const supabase = await createClient()

  try {
    const { data: events } = await supabase
      .from('calendar_events')
      .select('*')
      .eq('user_id', userId)
      .gte('start_time', `${date}T00:00:00`)
      .lt('start_time', `${date}T23:59:59`)
      .order('start_time', { ascending: true })

    if (!events) {
      return []
    }

    return events.map(e => ({
      id: e.id,
      userId: e.user_id,
      title: e.title,
      startTime: e.start_time,
      endTime: e.end_time,
      location: e.location,
      attendees: e.attendees ? JSON.parse(e.attendees) : undefined,
      description: e.description,
      meetingPrepId: e.meeting_prep_id,
      followUpDraftId: e.follow_up_draft_id,
    }))
  } catch (error) {
    console.warn('Failed to get calendar events:', error)
    return []
  }
}

/**
 * Get calendar events for date range
 */
async function getCalendarEventsForDateRange(
  userId: string,
  startDate: string,
  endDate: string
): Promise<CalendarEvent[]> {
  const supabase = await createClient()

  try {
    const { data: events } = await supabase
      .from('calendar_events')
      .select('*')
      .eq('user_id', userId)
      .gte('start_time', `${startDate}T00:00:00`)
      .lt('start_time', `${endDate}T23:59:59`)
      .order('start_time', { ascending: true })

    if (!events) {
      return []
    }

    return events.map(e => ({
      id: e.id,
      userId: e.user_id,
      title: e.title,
      startTime: e.start_time,
      endTime: e.end_time,
      location: e.location,
      attendees: e.attendees ? JSON.parse(e.attendees) : undefined,
      description: e.description,
      meetingPrepId: e.meeting_prep_id,
      followUpDraftId: e.follow_up_draft_id,
    }))
  } catch (error) {
    console.warn('Failed to get calendar events:', error)
    return []
  }
}

/**
 * Get tasks for date
 */
async function getTasksForDate(userId: string, date: string): Promise<Task[]> {
  const supabase = await createClient()

  try {
    const { data: tasks } = await supabase
      .from('tasks')
      .select('*')
      .eq('user_id', userId)
      .eq('due_date', date)
      .order('priority', { ascending: false })
      .order('created_at', { ascending: true })

    if (!tasks) {
      return []
    }

    return tasks.map(t => ({
      id: t.id,
      userId: t.user_id,
      title: t.title,
      description: t.description,
      dueDate: t.due_date,
      status: t.status,
      priority: t.priority,
      source: t.source,
    }))
  } catch (error) {
    console.warn('Failed to get tasks:', error)
    return []
  }
}

/**
 * Get tasks for date range
 */
async function getTasksForDateRange(
  userId: string,
  startDate: string,
  endDate: string
): Promise<Task[]> {
  const supabase = await createClient()

  try {
    const { data: tasks } = await supabase
      .from('tasks')
      .select('*')
      .eq('user_id', userId)
      .gte('due_date', startDate)
      .lte('due_date', endDate)
      .order('priority', { ascending: false })
      .order('due_date', { ascending: true })

    if (!tasks) {
      return []
    }

    return tasks.map(t => ({
      id: t.id,
      userId: t.user_id,
      title: t.title,
      description: t.description,
      dueDate: t.due_date,
      status: t.status,
      priority: t.priority,
      source: t.source,
    }))
  } catch (error) {
    console.warn('Failed to get tasks:', error)
    return []
  }
}

/**
 * Get follow-throughs for date
 */
async function getFollowThroughsForDate(
  userId: string,
  date: string
): Promise<FollowThrough[]> {
  const supabase = await createClient()

  try {
    const { data: followThroughs } = await supabase
      .from('follow_throughs')
      .select('*')
      .eq('user_id', userId)
      .eq('due_date', date)
      .eq('status', 'pending')
      .order('created_at', { ascending: true })

    if (!followThroughs) {
      return []
    }

    return followThroughs.map(f => ({
      id: f.id,
      userId: f.user_id,
      title: f.title,
      description: f.description,
      dueDate: f.due_date,
      status: f.status,
      relatedTo: f.related_to,
    }))
  } catch (error) {
    console.warn('Failed to get follow-throughs:', error)
    return []
  }
}

/**
 * Get follow-throughs for date range
 */
async function getFollowThroughsForDateRange(
  userId: string,
  startDate: string,
  endDate: string
): Promise<FollowThrough[]> {
  const supabase = await createClient()

  try {
    const { data: followThroughs } = await supabase
      .from('follow_throughs')
      .select('*')
      .eq('user_id', userId)
      .gte('due_date', startDate)
      .lte('due_date', endDate)
      .eq('status', 'pending')
      .order('due_date', { ascending: true })

    if (!followThroughs) {
      return []
    }

    return followThroughs.map(f => ({
      id: f.id,
      userId: f.user_id,
      title: f.title,
      description: f.description,
      dueDate: f.due_date,
      status: f.status,
      relatedTo: f.related_to,
    }))
  } catch (error) {
    console.warn('Failed to get follow-throughs:', error)
    return []
  }
}

/**
 * Get meeting preps for events
 */
async function getMeetingPrepsForEvents(
  userId: string,
  eventIds: string[]
): Promise<MeetingPrep[]> {
  if (eventIds.length === 0) {
    return []
  }

  const supabase = await createClient()

  try {
    const { data: preps } = await supabase
      .from('meeting_preps')
      .select('*')
      .eq('user_id', userId)
      .in('event_id', eventIds)

    if (!preps) {
      return []
    }

    return preps.map(p => ({
      id: p.id,
      userId: p.user_id,
      eventId: p.event_id,
      agenda: p.agenda,
      talkingPoints: p.talking_points ? JSON.parse(p.talking_points) : undefined,
      questions: p.questions ? JSON.parse(p.questions) : undefined,
      context: p.context,
      createdAt: p.created_at,
    }))
  } catch (error) {
    console.warn('Failed to get meeting preps:', error)
    return []
  }
}

/**
 * Generate today's summary
 */
async function generateTodaySummary(
  commitments: Commitment[],
  calendarEvents: CalendarEvent[],
  tasks: Task[],
  followThroughs: FollowThrough[],
  meetingPreps: MeetingPrep[]
): Promise<string> {
  const openai = getOpenAIClient()

  const prompt = `Generate a concise summary for today:

Commitments (${commitments.length}):
${commitments.map(c => `- ${c.title}${c.dueDate ? ` (due ${c.dueDate})` : ''}`).join('\n')}

Calendar Events (${calendarEvents.length}):
${calendarEvents.map(e => `- ${e.title} at ${e.startTime}`).join('\n')}

Tasks (${tasks.length}):
${tasks.map(t => `- ${t.title}${t.priority ? ` [${t.priority}]` : ''}`).join('\n')}

Follow-throughs (${followThroughs.length}):
${followThroughs.map(f => `- ${f.title}`).join('\n')}

Meetings with prep (${meetingPreps.length}):
${meetingPreps.map(m => `- Meeting prep ready`).join('\n')}

Provide a concise, actionable summary of what's on the plate today.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a personal productivity assistant. Create concise, actionable daily summaries.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.5,
    })

    return response.choices[0]?.message?.content || ''
  } catch (error) {
    console.warn('Summary generation failed:', error)
    return `Today: ${commitments.length} commitments, ${calendarEvents.length} events, ${tasks.length} tasks`
  }
}

/**
 * Generate week summary
 */
async function generateWeekSummary(
  commitments: Commitment[],
  calendarEvents: CalendarEvent[],
  tasks: Task[],
  followThroughs: FollowThrough[]
): Promise<string> {
  const openai = getOpenAIClient()

  const prompt = `Generate a concise summary for this week:

Commitments (${commitments.length}):
${commitments.slice(0, 10).map(c => `- ${c.title}`).join('\n')}

Calendar Events (${calendarEvents.length}):
${calendarEvents.slice(0, 10).map(e => `- ${e.title} on ${e.startTime.split('T')[0]}`).join('\n')}

Tasks (${tasks.length}):
${tasks.slice(0, 10).map(t => `- ${t.title}`).join('\n')}

Follow-throughs (${followThroughs.length}):
${followThroughs.slice(0, 10).map(f => `- ${f.title}`).join('\n')}

Provide a concise weekly overview.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a personal productivity assistant. Create concise weekly summaries.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.5,
    })

    return response.choices[0]?.message?.content || ''
  } catch (error) {
    console.warn('Week summary generation failed:', error)
    return `This week: ${commitments.length} commitments, ${calendarEvents.length} events, ${tasks.length} tasks`
  }
}

/**
 * Extract priorities
 */
function extractPriorities(
  commitments: Commitment[],
  tasks: Task[],
  calendarEvents: CalendarEvent[]
): string[] {
  const priorities: string[] = []

  // High priority commitments
  const highPriorityCommitments = commitments.filter(c => c.priority === 'high')
  highPriorityCommitments.forEach(c => {
    priorities.push(c.title)
  })

  // High priority tasks
  const highPriorityTasks = tasks.filter(t => t.priority === 'high')
  highPriorityTasks.forEach(t => {
    priorities.push(t.title)
  })

  // Important meetings
  const importantMeetings = calendarEvents.filter(e => e.attendees && e.attendees.length > 2)
  importantMeetings.forEach(e => {
    priorities.push(`Prepare for: ${e.title}`)
  })

  return priorities.slice(0, 5) // Top 5 priorities
}

/**
 * Extract weekly goals
 */
function extractWeeklyGoals(commitments: Commitment[], tasks: Task[]): string[] {
  const goals: string[] = []

  // Commitments due this week
  const weekCommitments = commitments.filter(c => c.dueDate)
  weekCommitments.forEach(c => {
    goals.push(`Complete: ${c.title}`)
  })

  // High priority tasks
  const highPriorityTasks = tasks.filter(t => t.priority === 'high')
  highPriorityTasks.forEach(t => {
    goals.push(`Finish: ${t.title}`)
  })

  return goals.slice(0, 7) // Top 7 goals
}

/**
 * Create meeting prep packet
 */
export async function createMeetingPrep(
  userId: string,
  eventId: string,
  options?: {
    agenda?: string
    talkingPoints?: string[]
    questions?: string[]
    context?: string
  }
): Promise<MeetingPrep> {
  const supabase = await createClient()

  const prepId = `prep_${Date.now()}_${Math.random().toString(36).substring(7)}`
  const prep: MeetingPrep = {
    id: prepId,
    userId,
    eventId,
    agenda: options?.agenda,
    talkingPoints: options?.talkingPoints,
    questions: options?.questions,
    context: options?.context,
    createdAt: new Date().toISOString(),
  }

  await supabase.from('meeting_preps').insert({
    id: prep.id,
    user_id: userId,
    event_id: eventId,
    agenda: prep.agenda,
    talking_points: prep.talkingPoints ? JSON.stringify(prep.talkingPoints) : null,
    questions: prep.questions ? JSON.stringify(prep.questions) : null,
    context: prep.context,
    created_at: prep.createdAt,
  })

  // Link to calendar event
  await supabase
    .from('calendar_events')
    .update({ meeting_prep_id: prep.id })
    .eq('id', eventId)

  return prep
}

/**
 * Create follow-up draft
 */
export async function createFollowUpDraft(
  userId: string,
  eventId: string,
  draft: string,
  recipients?: string[]
): Promise<FollowUpDraft> {
  const supabase = await createClient()

  const draftId = `draft_${Date.now()}_${Math.random().toString(36).substring(7)}`
  const followUp: FollowUpDraft = {
    id: draftId,
    userId,
    eventId,
    draft,
    recipients,
    createdAt: new Date().toISOString(),
  }

  await supabase.from('follow_up_drafts').insert({
    id: followUp.id,
    user_id: userId,
    event_id: eventId,
    draft: followUp.draft,
    recipients: followUp.recipients ? JSON.stringify(followUp.recipients) : null,
    created_at: followUp.createdAt,
  })

  // Link to calendar event
  await supabase
    .from('calendar_events')
    .update({ follow_up_draft_id: followUp.id })
    .eq('id', eventId)

  return followUp
}
