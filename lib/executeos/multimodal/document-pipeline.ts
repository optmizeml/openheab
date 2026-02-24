/**
 * Document Pipeline - PHASE 3
 * 
 * PDF/doc/video/audio -> Extract tasks -> Outcome contract -> Execute/assist/delegate
 * 
 * Flow:
 * 1. Process document (PDF/doc/video/audio)
 * 2. Extract actionable tasks
 * 3. Generate outcome contract
 * 4. Route to execute/assist/delegate
 * 5. Generate proof bundle
 */

import { getOpenAIClient } from '@/lib/openai'
import { analyzeMultimodal, type MultimodalAnalysis } from '../multimodal-engine'
import { analyzeVideo, type VideoAnalysis } from '../video-understanding'
import { analyzeAudio, type AudioAnalysis } from '../audio-intelligence'
import { generateOutcomeContract } from '../outcome-contracts'
import { generateExecutionPlan } from '../planner'
import type { ExecutionPlanCanonical } from '../types/canonical'
import { generateProofSummary, type ProofSummary } from '../proof-engine'
import type { RouterOutput } from '../router'

export interface DocumentTask {
  id: string
  description: string
  type: 'action' | 'follow_up' | 'calendar' | 'document' | 'other'
  priority: 'high' | 'medium' | 'low'
  dueDate?: string
  assignee?: string
  metadata?: Record<string, any>
  confidence: number
}

export interface DocumentPipelineResult {
  documentType: 'pdf' | 'doc' | 'video' | 'audio'
  analysis: MultimodalAnalysis | VideoAnalysis | AudioAnalysis
  extractedTasks: DocumentTask[]
  outcomeContract: any
  executionPlan?: ExecutionPlanCanonical
  executionMethod: 'execute' | 'assist' | 'delegate'
  proofBundle: ProofSummary
}

/**
 * Process document and extract tasks
 */
export async function processDocumentAndExtractTasks(
  document: {
    type: 'pdf' | 'doc' | 'video' | 'audio'
    content: string | Buffer
    url?: string
    metadata?: {
      filename?: string
      mimeType?: string
      size?: number
    }
  },
  userId: string,
  intent?: string
): Promise<DocumentPipelineResult> {
  // Analyze document based on type
  let analysis: MultimodalAnalysis | VideoAnalysis | AudioAnalysis
  let extractedTasks: DocumentTask[] = []

  if (document.type === 'video') {
    const videoAnalysis = await analyzeVideo({
      videoUrl: document.url,
      videoBuffer: Buffer.isBuffer(document.content) ? document.content : undefined,
      mimeType: document.metadata?.mimeType,
    })
    analysis = videoAnalysis
    extractedTasks = await extractTasksFromVideo(videoAnalysis, userId)
  } else if (document.type === 'audio') {
    const audioAnalysis = await analyzeAudio({
      audioUrl: document.url,
      audioBuffer: Buffer.isBuffer(document.content) ? document.content : undefined,
      mimeType: document.metadata?.mimeType,
    })
    analysis = audioAnalysis
    extractedTasks = await extractTasksFromAudio(audioAnalysis, userId)
  } else {
    // PDF or DOC
    const multimodalAnalysis = await analyzeMultimodal({
      type: document.type === 'pdf' ? 'pdf' : 'text',
      content: typeof document.content === 'string' ? document.content : Buffer.from(document.content).toString('utf-8'),
      metadata: document.metadata,
    })
    analysis = multimodalAnalysis
    extractedTasks = await extractTasksFromDocument(multimodalAnalysis, userId, intent)
  }

  // Generate outcome contract
  const outcomeContract = await generateOutcomeContract(
    intent || `Process ${document.type} and execute extracted tasks`,
    {
      mode: 'EXECUTE',
      domain: 'admin',
      actionability: 'requires_external_action',
      confidence: { mode: 0.8, domain: 0.8, actionability: 0.8 },
      reasoning: { mode: 'Document processing', domain: 'admin', actionability: 'Document processing' },
      requiresClarification: false,
    } as RouterOutput,
    {
      class: 'native_execution',
      executionPath: {
        method: 'mixed',
        steps: extractedTasks.map(task => ({ action: task.description })),
      },
    } as any,
    userId
  )

  // Determine execution method
  const executionMethod = determineExecutionMethod(extractedTasks)

  // Generate execution plan if executing
  let executionPlan: ExecutionPlanCanonical | undefined
  if (executionMethod === 'execute') {
    executionPlan = await generateExecutionPlan(
      `Execute tasks from ${document.type}`,
      'CUSTOM_EXECUTION',
      {
        speed: 'normal',
        riskTolerance: 'medium',
        maxSteps: extractedTasks.length,
      },
      userId,
      'EXECUTE',
      {
        mode: 'EXECUTE',
        domain: 'admin',
        actionability: 'requires_external_action',
        confidence: { mode: 0.8, domain: 0.8, actionability: 0.8 },
        reasoning: { mode: 'Document processing', domain: 'admin', actionability: 'Document processing' },
        requiresClarification: false,
      } as RouterOutput
    )
  }

  // Generate proof bundle with document proof anchor
  const proofBundle = generateProofSummary(
    `document_${Date.now()}`,
    {
      class: executionMethod === 'execute' ? 'native_execution' : 'assisted',
      executionPath: {
        method: executionMethod,
        steps: extractedTasks.map(task => ({ action: task.description })),
      },
    } as any,
    outcomeContract,
    undefined, // events
    {
      proofAnchors: [
        {
          type: document.type === 'video' ? 'video' : document.type === 'audio' ? 'audio' : 'document',
          value: document.url || (typeof document.content === 'string' ? document.content.substring(0, 100) : 'binary'),
          timestamp: new Date().toISOString(),
          description: `Source ${document.type} document`,
          metadata: {
            filename: document.metadata?.filename,
            mimeType: document.metadata?.mimeType,
            size: document.metadata?.size,
          },
        },
      ],
    }
  )

  return {
    documentType: document.type,
    analysis,
    extractedTasks,
    outcomeContract,
    executionPlan,
    executionMethod,
    proofBundle,
  }
}

/**
 * Extract tasks from video analysis
 */
async function extractTasksFromVideo(
  analysis: VideoAnalysis,
  userId: string
): Promise<DocumentTask[]> {
  const tasks: DocumentTask[] = []

  // Extract tasks from steps
  for (const step of analysis.steps) {
    tasks.push({
      id: `task_${Date.now()}_${tasks.length}`,
      description: step,
      type: 'action',
      priority: 'medium',
      confidence: 0.7,
    })
  }

  // Extract risks as follow-ups
  if (analysis.risks) {
    for (const risk of analysis.risks) {
      tasks.push({
        id: `task_${Date.now()}_${tasks.length}`,
        description: `Address risk: ${risk}`,
        type: 'follow_up',
        priority: 'high',
        confidence: 0.8,
      })
    }
  }

  return tasks
}

/**
 * Extract tasks from audio analysis
 */
async function extractTasksFromAudio(
  analysis: AudioAnalysis,
  userId: string
): Promise<DocumentTask[]> {
  const tasks: DocumentTask[] = []

  // Extract action items
  if (analysis.actionItems) {
    for (const item of analysis.actionItems) {
      tasks.push({
        id: `task_${Date.now()}_${tasks.length}`,
        description: item,
        type: 'action',
        priority: 'medium',
        confidence: 0.7,
      })
    }
  }

  // Extract key points as follow-ups
  for (const point of analysis.keyPoints) {
    tasks.push({
      id: `task_${Date.now()}_${tasks.length}`,
      description: `Follow up on: ${point}`,
      type: 'follow_up',
      priority: 'low',
      confidence: 0.6,
    })
  }

  return tasks
}

/**
 * Extract tasks from document analysis
 */
async function extractTasksFromDocument(
  analysis: MultimodalAnalysis,
  userId: string,
  intent?: string
): Promise<DocumentTask[]> {
  const openai = getOpenAIClient()
  const tasks: DocumentTask[] = []

  // Use LLM to extract actionable tasks from document
  const prompt = `Extract actionable tasks from this document analysis:

Summary: ${analysis.summary}
Key Facts: ${analysis.keyFacts.join(', ')}

${intent ? `User Intent: ${intent}` : ''}

For each actionable task, identify:
1. Task description
2. Type (action, follow_up, calendar, document, other)
3. Priority (high, medium, low)
4. Due date (if mentioned)
5. Assignee (if mentioned)
6. Confidence (0-1)

Return JSON array of tasks.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const result = JSON.parse(response.choices[0]?.message?.content || '{}')
    const extractedTasks = result.tasks || []

    for (const taskData of extractedTasks) {
      tasks.push({
        id: `task_${Date.now()}_${tasks.length}`,
        description: taskData.description || taskData.task,
        type: taskData.type || 'action',
        priority: taskData.priority || 'medium',
        dueDate: taskData.dueDate,
        assignee: taskData.assignee,
        metadata: taskData.metadata,
        confidence: taskData.confidence || 0.7,
      })
    }
  } catch (error) {
    console.warn('Task extraction failed:', error)
    
    // Fallback: create tasks from key facts
    for (const fact of analysis.keyFacts.slice(0, 5)) {
      tasks.push({
        id: `task_${Date.now()}_${tasks.length}`,
        description: fact,
        type: 'action',
        priority: 'medium',
        confidence: 0.6,
      })
    }
  }

  return tasks
}

/**
 * Determine execution method based on tasks
 */
function determineExecutionMethod(tasks: DocumentTask[]): 'execute' | 'assist' | 'delegate' {
  // If all tasks are high confidence and actionable, execute
  const highConfidenceTasks = tasks.filter(t => t.confidence > 0.8 && t.type === 'action')
  
  if (highConfidenceTasks.length === tasks.length && tasks.length > 0) {
    return 'execute'
  }

  // If mixed or low confidence, assist
  if (tasks.some(t => t.confidence < 0.6) || tasks.some(t => t.type !== 'action')) {
    return 'assist'
  }

  // If external tasks (calendar, document creation), delegate
  if (tasks.some(t => t.type === 'calendar' || t.type === 'document')) {
    return 'delegate'
  }

  return 'assist'
}
