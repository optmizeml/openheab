/**
 * Personal Pack
 * 
 * Structured completion for personal tasks.
 */

import { getOpenAIClient } from '@/lib/openai'

export interface PersonalPackOutput {
  routine: Array<{
    time: string
    activity: string
    duration: string
  }>
  reminders: Array<{
    task: string
    frequency: string
    trigger: string
  }>
  habitPlan: {
    habit: string
    goal: string
    steps: string[]
    tracking: string[]
    milestones: string[]
  }
  checklist: string[]
}

export async function generatePersonalPack(
  intentText: string,
  context?: {
    goals?: string[]
    schedule?: string
  }
): Promise<PersonalPackOutput> {
  const openai = getOpenAIClient()

  const prompt = `Generate a personal pack for: ${intentText}

Context:
${context?.goals ? `Goals: ${context.goals.join(', ')}` : ''}
${context?.schedule ? `Schedule: ${context.schedule}` : ''}

Return JSON:
{
  "routine": [
    {
      "time": "Time",
      "activity": "Activity",
      "duration": "Duration"
    }
  ],
  "reminders": [
    {
      "task": "Task",
      "frequency": "Frequency",
      "trigger": "Trigger"
    }
  ],
  "habitPlan": {
    "habit": "Habit",
    "goal": "Goal",
    "steps": ["Step 1", "Step 2"],
    "tracking": ["Metric 1", "Metric 2"],
    "milestones": ["Milestone 1", "Milestone 2"]
  },
  "checklist": ["Item 1", "Item 2"]
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a personal productivity coach. Generate complete personal plans.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.7,
    })

    const content = response.choices[0]?.message?.content
    if (!content) {
      return createDefaultPersonalPack()
    }

    const parsed = JSON.parse(content)
    return {
      routine: Array.isArray(parsed.routine) ? parsed.routine : [],
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
      habitPlan: parsed.habitPlan || { habit: '', goal: '', steps: [], tracking: [], milestones: [] },
      checklist: Array.isArray(parsed.checklist) ? parsed.checklist : createDefaultChecklist(),
    }
  } catch (error) {
    console.warn('Failed to generate personal pack:', error)
    return createDefaultPersonalPack()
  }
}

function createDefaultPersonalPack(): PersonalPackOutput {
  return {
    routine: [],
    reminders: [],
    habitPlan: { habit: '', goal: '', steps: [], tracking: [], milestones: [] },
    checklist: createDefaultChecklist(),
  }
}

function createDefaultChecklist(): string[] {
  return [
    'Routine planned',
    'Reminders set',
    'Habit plan created',
    'Tracking system ready',
    'Milestones defined',
  ]
}
