/**
 * Admin Pack
 * 
 * Structured completion for administrative tasks.
 */

import { getOpenAIClient } from '@/lib/openai'

export interface AdminPackOutput {
  meetingAgenda: {
    title: string
    items: Array<{
      topic: string
      duration: string
      owner?: string
    }>
  }
  followUpEmail: {
    subject: string
    body: string
  }
  actionItems: Array<{
    task: string
    owner: string
    dueDate: string
  }>
  checklist: string[]
}

export async function generateAdminPack(
  intentText: string,
  context?: {
    meetingType?: string
    participants?: string[]
  }
): Promise<AdminPackOutput> {
  const openai = getOpenAIClient()

  const prompt = `Generate an admin pack for: ${intentText}

Context:
${context?.meetingType ? `Meeting Type: ${context.meetingType}` : ''}
${context?.participants ? `Participants: ${context.participants.join(', ')}` : ''}

Return JSON:
{
  "meetingAgenda": {
    "title": "Meeting title",
    "items": [
      {
        "topic": "Topic",
        "duration": "Duration",
        "owner": "Owner"
      }
    ]
  },
  "followUpEmail": {
    "subject": "Email subject",
    "body": "Email body"
  },
  "actionItems": [
    {
      "task": "Task",
      "owner": "Owner",
      "dueDate": "Due date"
    }
  ],
  "checklist": ["Item 1", "Item 2"]
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are an administrative assistant. Generate complete admin materials.',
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
      return createDefaultAdminPack()
    }

    const parsed = JSON.parse(content)
    return {
      meetingAgenda: parsed.meetingAgenda || { title: '', items: [] },
      followUpEmail: parsed.followUpEmail || { subject: '', body: '' },
      actionItems: Array.isArray(parsed.actionItems) ? parsed.actionItems : [],
      checklist: Array.isArray(parsed.checklist) ? parsed.checklist : createDefaultChecklist(),
    }
  } catch (error) {
    console.warn('Failed to generate admin pack:', error)
    return createDefaultAdminPack()
  }
}

function createDefaultAdminPack(): AdminPackOutput {
  return {
    meetingAgenda: { title: '', items: [] },
    followUpEmail: { subject: '', body: '' },
    actionItems: [],
    checklist: createDefaultChecklist(),
  }
}

function createDefaultChecklist(): string[] {
  return [
    'Meeting agenda prepared',
    'Follow-up email drafted',
    'Action items defined',
    'Participants notified',
    'Calendar updated',
  ]
}
