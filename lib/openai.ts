import OpenAI from 'openai'

export const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
})

export function getOpenAIClient(): OpenAI {
  return openai
}

export interface AgentPromptOptions {
  userIdentity: {
    tone: string
    communicationStyle: string
    priorities: string[]
    boundaries: Record<string, any>
    rules: string[]
  }
  context?: Record<string, any>
  task: string
}

export async function generateWithIdentity(
  options: AgentPromptOptions,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const fullSystemPrompt = `${systemPrompt}

User Identity:
- Tone: ${options.userIdentity.tone}
- Communication Style: ${options.userIdentity.communicationStyle || 'professional'}
- Priorities: ${options.userIdentity.priorities.join(', ')}
- Boundaries: ${JSON.stringify(options.userIdentity.boundaries, null, 2)}
- Rules: ${options.userIdentity.rules.join('\n')}

${options.context ? `Context: ${JSON.stringify(options.context, null, 2)}` : ''}

CRITICAL: All responses must align with the user's identity, tone, and communication style above.`

  const response = await openai.chat.completions.create({
    model: 'gpt-4-turbo-preview',
    messages: [
      { role: 'system', content: fullSystemPrompt },
      { role: 'user', content: userPrompt },
    ],
    temperature: 0.7,
  })

  return response.choices[0]?.message?.content || ''
}
