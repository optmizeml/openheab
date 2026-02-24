// Weekly shareable recap generation

export interface WeeklyRecap {
  weekStart: string
  weekEnd: string
  totalActions: number
  timeSaved: string
  breakdown: {
    emails: number
    meetings: number
    tasks: number
    assignments: number
  }
  highlights: string[]
}

export function generateWeeklyRecap(
  actions: Array<{
    action_type: string
    status: string
    user_visible_summary: string | null
    explanation: string
    created_at: string
  }>
): WeeklyRecap {
  // Get last 7 days
  const weekEnd = new Date()
  const weekStart = new Date()
  weekStart.setDate(weekStart.getDate() - 7)

  const weekActions = actions.filter(action => {
    const actionDate = new Date(action.created_at)
    return actionDate >= weekStart && actionDate <= weekEnd && action.status === 'completed'
  })

  let timeSavedMinutes = 0
  const breakdown = {
    emails: 0,
    meetings: 0,
    tasks: 0,
    assignments: 0,
  }

  const highlights: string[] = []

  for (const action of weekActions) {
    switch (action.action_type) {
      case 'email_sent':
      case 'email_reply':
        timeSavedMinutes += 3
        breakdown.emails++
        if (highlights.length < 3 && action.user_visible_summary) {
          highlights.push(action.user_visible_summary)
        }
        break
      case 'calendar_accepted':
      case 'calendar_declined':
        timeSavedMinutes += 2
        breakdown.meetings++
        break
      case 'task_drafted':
      case 'task_created':
        timeSavedMinutes += 15
        breakdown.tasks++
        break
      case 'assignment_drafted':
      case 'assignment_section_drafted':
        timeSavedMinutes += 30
        breakdown.assignments++
        break
    }
  }

  const hours = Math.floor(timeSavedMinutes / 60)
  const minutes = timeSavedMinutes % 60
  const timeSaved = hours > 0 
    ? `${hours} hours and ${minutes} minutes`
    : `${minutes} minutes`

  return {
    weekStart: weekStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    weekEnd: weekEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    totalActions: weekActions.length,
    timeSaved,
    breakdown,
    highlights: highlights.slice(0, 3),
  }
}

export function formatWeeklyRecapText(recap: WeeklyRecap): string {
  const lines = [
    `📊 My Digital Self - Weekly Recap`,
    `${recap.weekStart} - ${recap.weekEnd}`,
    ``,
    `✅ ${recap.totalActions} actions handled automatically`,
    `⏱️  ${recap.timeSaved} saved`,
    ``,
    `Breakdown:`,
    `📧 ${recap.breakdown.emails} emails`,
    `📅 ${recap.breakdown.meetings} meetings`,
    `✅ ${recap.breakdown.tasks} tasks`,
    `📝 ${recap.breakdown.assignments} assignments`,
    ``,
  ]

  if (recap.highlights.length > 0) {
    lines.push(`Top highlights:`)
    recap.highlights.forEach((highlight, i) => {
      lines.push(`${i + 1}. ${highlight}`)
    })
    lines.push(``)
  }

  lines.push(`Powered by Digital Self OS`)

  return lines.join('\n')
}
