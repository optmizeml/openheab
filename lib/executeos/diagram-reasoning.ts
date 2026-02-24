/**
 * Diagram & Chart Reasoning
 * 
 * PHASE C: Multimodal Parity (Kimi++)
 * 
 * Flowcharts
 * Technical diagrams
 * Scientific visuals
 * Converts diagrams into workflows
 */

import { getOpenAIClient } from '@/lib/openai'

export interface DiagramAnalysisRequest {
  imageUrl?: string
  imageBuffer?: Buffer
  diagramType?: 'flowchart' | 'technical' | 'scientific' | 'organizational' | 'unknown'
  extractWorkflow?: boolean
}

export interface DiagramAnalysis {
  description: string
  diagramType: string
  elements: Array<{
    type: string
    label?: string
    position?: { x: number; y: number }
    connections?: string[]
  }>
  workflow?: {
    steps: Array<{ step: number; action: string; condition?: string }>
    decisionPoints: Array<{ condition: string; truePath: string; falsePath: string }>
  }
  insights: string[]
}

/**
 * Analyze diagram or chart
 */
export async function analyzeDiagram(
  request: DiagramAnalysisRequest
): Promise<DiagramAnalysis> {
  const openai = getOpenAIClient()

  // Convert image to base64 if buffer provided
  let imageContent: string | undefined
  if (request.imageBuffer) {
    imageContent = `data:image/png;base64,${request.imageBuffer.toString('base64')}`
  } else if (request.imageUrl) {
    imageContent = request.imageUrl
  }

  if (!imageContent) {
    throw new Error('No image provided for diagram analysis')
  }

  try {
    const systemPrompt = `You are a diagram analysis engine. Analyze diagrams, flowcharts, and charts.

Extract:
1. Diagram type (flowchart, technical diagram, organizational chart, etc.)
2. All elements (nodes, shapes, labels)
3. Connections/relationships
4. If flowchart: convert to step-by-step workflow
5. Key insights

Be precise and structured.`

    const userPrompt = `Analyze this diagram:
${request.diagramType ? `Type: ${request.diagramType}` : ''}
${request.extractWorkflow ? 'Extract workflow steps and decision points.' : ''}`

    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: systemPrompt,
        },
        {
          role: 'user',
          content: [
            { type: 'text', text: userPrompt },
            { type: 'image_url', image_url: { url: imageContent } },
          ],
        },
      ],
      temperature: 0.3,
      max_tokens: 2000,
    })

    const content = response.choices[0]?.message?.content || ''

    // Parse structured response (heuristic)
    const description = content.split('\n\n')[0] || content.substring(0, 300)

    // Extract diagram type
    const diagramType = request.diagramType || 
      (content.toLowerCase().includes('flowchart') ? 'flowchart' :
       content.toLowerCase().includes('technical') ? 'technical' :
       content.toLowerCase().includes('organizational') ? 'organizational' :
       'unknown')

    // Extract elements (heuristic - would need more sophisticated parsing)
    const elements: DiagramAnalysis['elements'] = []
    const elementMatches = content.match(/(?:Element|Node|Shape)\s+\d+[:\s]+(.+?)(?=\n|$)/gi)
    if (elementMatches) {
      elementMatches.forEach(match => {
        const label = match.replace(/^(?:Element|Node|Shape)\s+\d+[:\s]+/i, '').trim()
        elements.push({
          type: 'node',
          label,
        })
      })
    }

    // Extract workflow if requested
    let workflow: DiagramAnalysis['workflow'] | undefined
    if (request.extractWorkflow && diagramType === 'flowchart') {
      const steps: Array<{ step: number; action: string; condition?: string }> = []
      const stepMatches = content.match(/(?:Step|Action)\s+\d+[:\s]+(.+?)(?=\n|$)/gi)
      if (stepMatches) {
        stepMatches.forEach((match, index) => {
          const action = match.replace(/^(?:Step|Action)\s+\d+[:\s]+/i, '').trim()
          steps.push({
            step: index + 1,
            action,
          })
        })
      }

      const decisionPoints: Array<{ condition: string; truePath: string; falsePath: string }> = []
      const decisionMatches = content.match(/Decision[:\s]+(.+?)\s+→\s+(.+?)\s+else\s+(.+?)(?=\n|$)/gi)
      if (decisionMatches) {
        decisionMatches.forEach(match => {
          const parts = match.match(/Decision[:\s]+(.+?)\s+→\s+(.+?)\s+else\s+(.+)/i)
          if (parts) {
            decisionPoints.push({
              condition: parts[1],
              truePath: parts[2],
              falsePath: parts[3],
            })
          }
        })
      }

      if (steps.length > 0 || decisionPoints.length > 0) {
        workflow = {
          steps: steps.length > 0 ? steps : [{ step: 1, action: description }],
          decisionPoints,
        }
      }
    }

    // Extract insights
    const insights: string[] = []
    const insightMatches = content.match(/Insight[:\s]+(.+?)(?=\n|$)/gi)
    if (insightMatches) {
      insights.push(...insightMatches.map(m => m.replace(/^Insight[:\s]+/i, '').trim()))
    }

    return {
      description,
      diagramType,
      elements: elements.length > 0 ? elements : [{ type: 'unknown', label: description }],
      workflow,
      insights: insights.length > 0 ? insights : [description],
    }
  } catch (error) {
    console.error('Diagram analysis failed:', error)
    return {
      description: 'Unable to analyze diagram',
      diagramType: 'unknown',
      elements: [],
      insights: [],
    }
  }
}

/**
 * Convert flowchart to executable workflow
 */
export async function convertFlowchartToWorkflow(
  diagramAnalysis: DiagramAnalysis
): Promise<{
  steps: Array<{ step: number; action: string; condition?: string }>
  decisionPoints: Array<{ condition: string; truePath: string; falsePath: string }>
}> {
  if (diagramAnalysis.workflow) {
    return diagramAnalysis.workflow
  }

  // Fallback: extract from description
  return {
    steps: [{ step: 1, action: diagramAnalysis.description }],
    decisionPoints: [],
  }
}
