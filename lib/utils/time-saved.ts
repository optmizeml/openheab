// Time saved calculation heuristic

export interface TimeSavedMetrics {
  tasksHandled: number
  messagesHandled: number
  timeSavedMinutes: number
}

export function calculateTimeSaved(actions: Array<{
  action_type: string
  status: string
  created_at: string
}>): TimeSavedMetrics {
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const todayActions = actions.filter(action => {
    const actionDate = new Date(action.created_at)
    return actionDate >= today && action.status === 'completed'
  })

  let timeSavedMinutes = 0
  let tasksHandled = 0
  let messagesHandled = 0

  for (const action of todayActions) {
    switch (action.action_type) {
      case 'email_sent':
      case 'email_reply':
        messagesHandled++
        timeSavedMinutes += 3 // Email reply = 3 min
        break
      case 'calendar_accepted':
      case 'calendar_declined':
        timeSavedMinutes += 2 // Meeting handled = 2 min
        break
      case 'task_drafted':
      case 'task_created':
        tasksHandled++
        timeSavedMinutes += 15 // Task drafted = 15 min
        break
      case 'assignment_drafted':
      case 'assignment_section_drafted':
        timeSavedMinutes += 30 // Assignment section = 30 min
        break
      case 'daily_plan_generated':
        timeSavedMinutes += 10 // Daily planning = 10 min
        break
    }
  }

  return {
    tasksHandled,
    messagesHandled,
    timeSavedMinutes,
  }
}

export function formatTimeSaved(minutes: number): string {
  if (minutes < 60) {
    return `${minutes}m`
  }
  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`
}
