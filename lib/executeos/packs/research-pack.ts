/**
 * Research Pack
 * 
 * Structured completion for research tasks.
 */

import { getOpenAIClient } from '@/lib/openai'

export interface ResearchPackOutput {
  sources: Array<{
    title: string
    url?: string
    summary: string
    relevance: string
  }>
  summary: {
    keyFindings: string[]
    insights: string[]
    recommendations: string[]
  }
  actionPoints: Array<{
    action: string
    priority: 'high' | 'medium' | 'low'
    deadline?: string
  }>
  checklist: string[]
}

export async function generateResearchPack(
  intentText: string,
  context?: {
    researchTopic?: string
    depth?: 'shallow' | 'medium' | 'deep'
  }
): Promise<ResearchPackOutput> {
  const openai = getOpenAIClient()

  const prompt = `Generate a research pack for: ${intentText}

Context:
${context?.researchTopic ? `Research Topic: ${context.researchTopic}` : ''}
${context?.depth ? `Depth: ${context.depth}` : ''}

Return JSON:
{
  "sources": [
    {
      "title": "Source title",
      "url": "URL if available",
      "summary": "Summary",
      "relevance": "Why it's relevant"
    }
  ],
  "summary": {
    "keyFindings": ["Finding 1", "Finding 2"],
    "insights": ["Insight 1", "Insight 2"],
    "recommendations": ["Recommendation 1", "Recommendation 2"]
  },
  "actionPoints": [
    {
      "action": "Action",
      "priority": "high" | "medium" | "low",
      "deadline": "Deadline if applicable"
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
          content: 'You are a research analyst. Generate complete research reports.',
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
      return createDefaultResearchPack()
    }

    const parsed = JSON.parse(content)
    return {
      sources: Array.isArray(parsed.sources) ? parsed.sources : [],
      summary: parsed.summary || { keyFindings: [], insights: [], recommendations: [] },
      actionPoints: Array.isArray(parsed.actionPoints) ? parsed.actionPoints : [],
      checklist: Array.isArray(parsed.checklist) ? parsed.checklist : createDefaultChecklist(),
    }
  } catch (error) {
    console.warn('Failed to generate research pack:', error)
    return createDefaultResearchPack()
  }
}

function createDefaultResearchPack(): ResearchPackOutput {
  return {
    sources: [],
    summary: { keyFindings: [], insights: [], recommendations: [] },
    actionPoints: [],
    checklist: createDefaultChecklist(),
  }
}

function createDefaultChecklist(): string[] {
  return [
    'Sources identified',
    'Research conducted',
    'Summary generated',
    'Action points defined',
    'Report complete',
  ]
}
