// Daily recap calculation utilities

export interface DailyRecap {
  actionsHandled: number
  timeSaved: string
  topActions: Array<{
    action_type: string
    agent_name: string
    summary: string
    count: number
  }>
}

export function calculateDailyRecap(
  actions: Array<{
    id: string
    action_type: string
    agent_name: string
    status: string
    user_visible_summary: string | null
    explanation: string
    created_at: string
  }>
): DailyRecap {
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const todayActions = actions.filter(action => {
    const actionDate = new Date(action.created_at)
    return actionDate >= today && action.status === 'completed'
  })

  // Calculate time saved (using same heuristic as time-saved.ts)
  let timeSavedMinutes = 0
  for (const action of todayActions) {
    switch (action.action_type) {
      case 'email_sent':
      case 'email_reply':
        timeSavedMinutes += 3
        break
      case 'calendar_accepted':
      case 'calendar_declined':
        timeSavedMinutes += 2
        break
      case 'task_drafted':
      case 'task_created':
        timeSavedMinutes += 15
        break
      case 'assignment_drafted':
      case 'assignment_section_drafted':
        timeSavedMinutes += 30
        break
      case 'daily_plan_generated':
        timeSavedMinutes += 10
        break
    }
  }

  // Get top 3 actions by type
  const actionCounts: Record<string, { count: number; examples: Array<{ agent_name: string; summary: string }> }> = {}
  
  for (const action of todayActions) {
    const key = `${action.action_type}_${action.agent_name}`
    if (!actionCounts[key]) {
      actionCounts[key] = {
        count: 0,
        examples: [],
      }
    }
    actionCounts[key].count++
    if (actionCounts[key].examples.length < 1) {
      actionCounts[key].examples.push({
        agent_name: action.agent_name,
        summary: action.user_visible_summary || action.explanation.substring(0, 50),
      })
    }
  }

  const topActions = Object.entries(actionCounts)
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 3)
    .map(([key, data]) => {
      const [action_type, agent_name] = key.split('_', 2)
      return {
        action_type,
        agent_name: data.examples[0]?.agent_name || agent_name,
        summary: data.examples[0]?.summary || action_type,
        count: data.count,
      }
    })

  // Format time saved
  const hours = Math.floor(timeSavedMinutes / 60)
  const minutes = timeSavedMinutes % 60
  const timeSaved = hours > 0 
    ? `${hours}h ${minutes}m`
    : `${minutes}m`

  return {
    actionsHandled: todayActions.length,
    timeSaved,
    topActions,
  }
}
