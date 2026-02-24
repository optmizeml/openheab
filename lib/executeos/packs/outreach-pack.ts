/**
 * Outreach Pack
 * 
 * Structured completion for outreach planning tasks.
 */

import { getOpenAIClient } from '@/lib/openai'

export interface OutreachPackOutput {
  sequence: Array<{
    step: number
    channel: string
    message: string
    timing: string
  }>
  segmentation: {
    criteria: string[]
    groups: Array<{
      name: string
      description: string
      personalization: string
    }>
  }
  personalizationRules: string[]
  checklist: string[]
}

export async function generateOutreachPack(
  intentText: string,
  context?: {
    channels?: string[]
    targetAudience?: string
  }
): Promise<OutreachPackOutput> {
  const openai = getOpenAIClient()

  const prompt = `Generate an outreach pack for: ${intentText}

Context:
${context?.channels ? `Channels: ${context.channels.join(', ')}` : ''}
${context?.targetAudience ? `Target Audience: ${context.targetAudience}` : ''}

Return JSON:
{
  "sequence": [
    {
      "step": 1,
      "channel": "email",
      "message": "First touchpoint message",
      "timing": "Day 1"
    }
  ],
  "segmentation": {
    "criteria": ["Criteria 1", "Criteria 2"],
    "groups": [
      {
        "name": "Group name",
        "description": "Group description",
        "personalization": "How to personalize"
      }
    ]
  },
  "personalizationRules": ["Rule 1", "Rule 2"],
  "checklist": ["Item 1", "Item 2"]
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are an outreach strategy expert. Generate complete outreach plans.',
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
      return createDefaultOutreachPack()
    }

    const parsed = JSON.parse(content)
    return {
      sequence: Array.isArray(parsed.sequence) ? parsed.sequence : [],
      segmentation: parsed.segmentation || { criteria: [], groups: [] },
      personalizationRules: Array.isArray(parsed.personalizationRules) ? parsed.personalizationRules : [],
      checklist: Array.isArray(parsed.checklist) ? parsed.checklist : createDefaultChecklist(),
    }
  } catch (error) {
    console.warn('Failed to generate outreach pack:', error)
    return createDefaultOutreachPack()
  }
}

function createDefaultOutreachPack(): OutreachPackOutput {
  return {
    sequence: [],
    segmentation: { criteria: [], groups: [] },
    personalizationRules: [],
    checklist: createDefaultChecklist(),
  }
}

function createDefaultChecklist(): string[] {
  return [
    'Outreach sequence planned',
    'Segmentation defined',
    'Personalization rules set',
    'Messages drafted',
    'Timing scheduled',
  ]
}
