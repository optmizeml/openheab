/**
 * Job Pack
 * 
 * Structured completion for job application tasks.
 */

import { getOpenAIClient } from '@/lib/openai'

export interface JobPackOutput {
  resumeTailoring: {
    summary: string
    keywords: string[]
    modifications: string[]
  }
  coverLetter: {
    opening: string
    body: string
    closing: string
  }
  applicationChecklist: string[]
}

export async function generateJobPack(
  intentText: string,
  context?: {
    jobDescription?: string
    resume?: string
  }
): Promise<JobPackOutput> {
  const openai = getOpenAIClient()

  const prompt = `Generate a job application pack for: ${intentText}

Context:
${context?.jobDescription ? `Job Description: ${context.jobDescription}` : ''}

Return JSON:
{
  "resumeTailoring": {
    "summary": "How to tailor resume",
    "keywords": ["keyword1", "keyword2"],
    "modifications": ["Modification 1", "Modification 2"]
  },
  "coverLetter": {
    "opening": "Cover letter opening",
    "body": "Cover letter body",
    "closing": "Cover letter closing"
  },
  "applicationChecklist": ["Item 1", "Item 2"]
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a career coach. Generate complete job application materials.',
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
      return createDefaultJobPack()
    }

    const parsed = JSON.parse(content)
    return {
      resumeTailoring: parsed.resumeTailoring || { summary: '', keywords: [], modifications: [] },
      coverLetter: parsed.coverLetter || { opening: '', body: '', closing: '' },
      applicationChecklist: Array.isArray(parsed.applicationChecklist) ? parsed.applicationChecklist : createDefaultChecklist(),
    }
  } catch (error) {
    console.warn('Failed to generate job pack:', error)
    return createDefaultJobPack()
  }
}

function createDefaultJobPack(): JobPackOutput {
  return {
    resumeTailoring: { summary: '', keywords: [], modifications: [] },
    coverLetter: { opening: '', body: '', closing: '' },
    applicationChecklist: createDefaultChecklist(),
  }
}

function createDefaultChecklist(): string[] {
  return [
    'Resume tailored',
    'Cover letter written',
    'Application materials ready',
    'References prepared',
    'Portfolio updated',
  ]
}
