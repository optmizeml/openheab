/**
 * Sales Script Pack
 * 
 * Structured completion for sales script tasks.
 * Outputs: finished script, checklist, optional execution options.
 */

import { getOpenAIClient } from '@/lib/openai'

export interface SalesScriptPackOutput {
  script: {
    hook: string
    offer: string
    objections: Array<{
      objection: string
      response: string
    }>
    closing: string
    followUp: string
  }
  checklist: string[]
  nextActions?: string[]
}

export async function generateSalesScriptPack(
  intentText: string,
  context?: {
    offer?: string
    targetAudience?: string
    objections?: string[]
  }
): Promise<SalesScriptPackOutput> {
  const openai = getOpenAIClient()

  const prompt = `Generate a complete sales script pack for: ${intentText}

Context:
${context?.offer ? `Offer: ${context.offer}` : ''}
${context?.targetAudience ? `Target Audience: ${context.targetAudience}` : ''}
${context?.objections ? `Common Objections: ${context.objections.join(', ')}` : ''}

Return JSON:
{
  "script": {
    "hook": "Opening line that grabs attention",
    "offer": "Clear value proposition",
    "objections": [
      {
        "objection": "Common objection",
        "response": "How to handle it"
      }
    ],
    "closing": "How to close",
    "followUp": "Follow-up message"
  },
  "checklist": [
    "Checklist item 1",
    "Checklist item 2"
  ]
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a sales script expert. Generate complete, actionable sales scripts.',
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
      return createDefaultSalesScriptPack(intentText)
    }

    const parsed = JSON.parse(content)
    return {
      script: parsed.script || createDefaultScript(),
      checklist: Array.isArray(parsed.checklist) ? parsed.checklist : createDefaultChecklist(),
    }
  } catch (error) {
    console.warn('Failed to generate sales script pack:', error)
    return createDefaultSalesScriptPack(intentText)
  }
}

function createDefaultSalesScriptPack(intentText: string): SalesScriptPackOutput {
  return {
    script: createDefaultScript(),
    checklist: createDefaultChecklist(),
  }
}

function createDefaultScript() {
  return {
    hook: 'Opening line',
    offer: 'Value proposition',
    objections: [],
    closing: 'Closing statement',
    followUp: 'Follow-up message',
  }
}

function createDefaultChecklist(): string[] {
  return [
    'Script generated',
    'Hook is attention-grabbing',
    'Offer is clear',
    'Objections handled',
    'Closing is strong',
    'Follow-up planned',
  ]
}
