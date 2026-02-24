/**
 * Content Pack
 * 
 * Structured completion for content creation tasks.
 */

import { getOpenAIClient } from '@/lib/openai'

export interface ContentPackOutput {
  hooks: string[]
  scripts: Array<{
    platform: string
    content: string
    timing: string
  }>
  schedule: Array<{
    day: string
    content: string
    platform: string
  }>
  repurposing: Array<{
    original: string
    adapted: string
    platform: string
  }>
  checklist: string[]
}

export async function generateContentPack(
  intentText: string,
  context?: {
    platforms?: string[]
    niche?: string
  }
): Promise<ContentPackOutput> {
  const openai = getOpenAIClient()

  const prompt = `Generate a content pack for: ${intentText}

Context:
${context?.platforms ? `Platforms: ${context.platforms.join(', ')}` : ''}
${context?.niche ? `Niche: ${context.niche}` : ''}

Return JSON:
{
  "hooks": ["Hook 1", "Hook 2"],
  "scripts": [
    {
      "platform": "platform",
      "content": "Content",
      "timing": "When to post"
    }
  ],
  "schedule": [
    {
      "day": "Day",
      "content": "Content",
      "platform": "Platform"
    }
  ],
  "repurposing": [
    {
      "original": "Original content",
      "adapted": "Adapted content",
      "platform": "Target platform"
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
          content: 'You are a content strategist. Generate complete content plans.',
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
      return createDefaultContentPack()
    }

    const parsed = JSON.parse(content)
    return {
      hooks: Array.isArray(parsed.hooks) ? parsed.hooks : [],
      scripts: Array.isArray(parsed.scripts) ? parsed.scripts : [],
      schedule: Array.isArray(parsed.schedule) ? parsed.schedule : [],
      repurposing: Array.isArray(parsed.repurposing) ? parsed.repurposing : [],
      checklist: Array.isArray(parsed.checklist) ? parsed.checklist : createDefaultChecklist(),
    }
  } catch (error) {
    console.warn('Failed to generate content pack:', error)
    return createDefaultContentPack()
  }
}

function createDefaultContentPack(): ContentPackOutput {
  return {
    hooks: [],
    scripts: [],
    schedule: [],
    repurposing: [],
    checklist: createDefaultChecklist(),
  }
}

function createDefaultChecklist(): string[] {
  return [
    'Hooks generated',
    'Scripts created',
    'Schedule planned',
    'Repurposing strategy defined',
    'Content ready to publish',
  ]
}
