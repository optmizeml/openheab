/**
 * Operations Pack
 * 
 * Structured completion for operations tasks.
 */

import { getOpenAIClient } from '@/lib/openai'

export interface OperationsPackOutput {
  sop: {
    title: string
    steps: Array<{
      step: number
      action: string
      notes?: string
    }>
    tools: string[]
    checkpoints: string[]
  }
  checklist: Array<{
    item: string
    responsible: string
    verification: string
  }>
  delegation: Array<{
    task: string
    assignee: string
    instructions: string
    deadline: string
  }>
}

export async function generateOperationsPack(
  intentText: string,
  context?: {
    processType?: string
    team?: string[]
  }
): Promise<OperationsPackOutput> {
  const openai = getOpenAIClient()

  const prompt = `Generate an operations pack for: ${intentText}

Context:
${context?.processType ? `Process Type: ${context.processType}` : ''}
${context?.team ? `Team: ${context.team.join(', ')}` : ''}

Return JSON:
{
  "sop": {
    "title": "SOP title",
    "steps": [
      {
        "step": 1,
        "action": "Action",
        "notes": "Notes if any"
      }
    ],
    "tools": ["Tool 1", "Tool 2"],
    "checkpoints": ["Checkpoint 1", "Checkpoint 2"]
  },
  "checklist": [
    {
      "item": "Item",
      "responsible": "Person",
      "verification": "How to verify"
    }
  ],
  "delegation": [
    {
      "task": "Task",
      "assignee": "Assignee",
      "instructions": "Instructions",
      "deadline": "Deadline"
    }
  ]
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are an operations expert. Generate complete SOPs and operational plans.',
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
      return createDefaultOperationsPack()
    }

    const parsed = JSON.parse(content)
    return {
      sop: parsed.sop || { title: '', steps: [], tools: [], checkpoints: [] },
      checklist: Array.isArray(parsed.checklist) ? parsed.checklist : [],
      delegation: Array.isArray(parsed.delegation) ? parsed.delegation : [],
    }
  } catch (error) {
    console.warn('Failed to generate operations pack:', error)
    return createDefaultOperationsPack()
  }
}

function createDefaultOperationsPack(): OperationsPackOutput {
  return {
    sop: { title: '', steps: [], tools: [], checkpoints: [] },
    checklist: [],
    delegation: [],
  }
}
