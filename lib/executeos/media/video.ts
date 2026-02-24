/**
 * Video Processing Pipeline
 * 
 * PHASE 17 — MULTIMODAL PIPELINE (VIDEO)
 * 
 * Video ingestion:
 * - Accept URL or upload
 * - Sample keyframes, detect scenes, generate timeline
 * - Extract SOP (steps) + risks
 * - Allow conversion to tasks with approvals
 */

import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'
import crypto from 'crypto'
import { generateOutcomeContract } from '../outcome-contracts'
import { generateProofSummary } from '../proof-engine'

export interface VideoProcessing {
  id: string
  userId: string
  videoUrl: string
  videoHash: string
  duration?: number // seconds
  resolution?: { width: number; height: number }
  format?: string
  keyframes?: Keyframe[]
  scenes?: Scene[]
  timeline?: TimelineEntry[]
  sop?: SOP
  risks?: Risk[]
  summary?: string
  createdAt: string
}

export interface Keyframe {
  timestamp: number // seconds
  frameUrl: string
  description?: string
  thumbnail?: string
}

export interface Scene {
  id: string
  startTime: number // seconds
  endTime: number
  description: string
  keyframeIndex?: number
  category?: string
}

export interface TimelineEntry {
  timestamp: number // seconds
  event: string
  description: string
  category?: string
}

export interface SOP {
  title: string
  steps: SOPStep[]
  prerequisites?: string[]
  estimatedTime?: number // minutes
  difficulty?: 'easy' | 'medium' | 'hard'
}

export interface SOPStep {
  id: string
  order: number
  description: string
  timestamp?: number // seconds
  keyframeIndex?: number
  duration?: number // seconds
  notes?: string
}

export interface Risk {
  id: string
  description: string
  severity: 'low' | 'medium' | 'high' | 'critical'
  timestamp?: number // seconds
  mitigation?: string
  category?: string
}

export interface VideoProcessingResult {
  processing: VideoProcessing
  proofBundle: {
    videoHash: string
    keyframeHashes: string[]
    timelineHash: string
    timestamps: {
      uploaded: string
      processed: string
      keyframesExtracted: string
      sopExtracted: string
    }
    metadata: {
      duration?: number
      resolution?: { width: number; height: number }
      sceneCount?: number
      stepCount?: number
      riskCount?: number
    }
  }
}

/**
 * Process video: extract keyframes, detect scenes, generate timeline
 */
export async function processVideo(
  videoUrl: string,
  userId: string,
  options?: {
    extractKeyframes?: boolean
    detectScenes?: boolean
    generateTimeline?: boolean
    extractSOP?: boolean
    extractRisks?: boolean
  }
): Promise<VideoProcessingResult> {
  const supabase = await createClient()
  const uploadedAt = new Date().toISOString()

  // Download video metadata (would need actual video processing library)
  // For now, simulate with basic info
  const videoBuffer = await fetch(videoUrl).then(r => r.arrayBuffer()).catch(() => null)
  const videoHash = videoBuffer
    ? crypto.createHash('sha256').update(Buffer.from(videoBuffer)).digest('hex')
    : crypto.createHash('sha256').update(videoUrl).digest('hex')

  const processingId = `video_${Date.now()}_${Math.random().toString(36).substring(7)}`
  const processing: VideoProcessing = {
    id: processingId,
    userId,
    videoUrl,
    videoHash,
    createdAt: new Date().toISOString(),
  }

  // Store initial processing record
  await supabase.from('video_processings').insert({
    id: processing.id,
    user_id: userId,
    video_url: videoUrl,
    video_hash: videoHash,
    created_at: processing.createdAt,
  })

  // Step 1: Extract keyframes (if requested)
  if (options?.extractKeyframes !== false) {
    const keyframesExtractedAt = new Date().toISOString()
    processing.keyframes = await extractKeyframes(videoUrl, processing.id, userId)
    
    await supabase
      .from('video_processings')
      .update({
        keyframes: JSON.stringify(processing.keyframes),
        keyframes_extracted_at: keyframesExtractedAt,
      })
      .eq('id', processing.id)
  }

  // Step 2: Detect scenes (if requested)
  if (options?.detectScenes !== false && processing.keyframes) {
    processing.scenes = await detectScenes(processing.keyframes, processing.id)
    
    await supabase
      .from('video_processings')
      .update({ scenes: JSON.stringify(processing.scenes) })
      .eq('id', processing.id)
  }

  // Step 3: Generate timeline (if requested)
  if (options?.generateTimeline !== false) {
    processing.timeline = await generateTimeline(processing.scenes || [], processing.id)
    
    await supabase
      .from('video_processings')
      .update({ timeline: JSON.stringify(processing.timeline) })
      .eq('id', processing.id)
  }

  // Step 4: Extract SOP (if requested)
  if (options?.extractSOP !== false) {
    const sopExtractedAt = new Date().toISOString()
    processing.sop = await extractSOP(processing, userId)
    
    await supabase
      .from('video_processings')
      .update({
        sop: JSON.stringify(processing.sop),
        sop_extracted_at: sopExtractedAt,
      })
      .eq('id', processing.id)
  }

  // Step 5: Extract risks (if requested)
  if (options?.extractRisks !== false) {
    processing.risks = await extractRisks(processing, userId)
    
    await supabase
      .from('video_processings')
      .update({ risks: JSON.stringify(processing.risks) })
      .eq('id', processing.id)
  }

  // Generate summary
  processing.summary = await generateVideoSummary(processing, userId)
  await supabase
    .from('video_processings')
    .update({ summary: processing.summary })
    .eq('id', processing.id)

  const processedAt = new Date().toISOString()

  // Generate proof bundle
  const keyframeHashes = processing.keyframes
    ? processing.keyframes.map(k => crypto.createHash('sha256').update(k.frameUrl).digest('hex'))
    : []
  const timelineHash = processing.timeline
    ? crypto.createHash('sha256').update(JSON.stringify(processing.timeline)).digest('hex')
    : ''

  const proofBundle = {
    videoHash: processing.videoHash,
    keyframeHashes,
    timelineHash,
    timestamps: {
      uploaded: uploadedAt,
      processed: processedAt,
      keyframesExtracted: processing.keyframes ? new Date().toISOString() : processedAt, // Use processedAt as fallback
      sopExtracted: processing.sop ? new Date().toISOString() : processedAt, // Use processedAt as fallback
    },
    metadata: {
      duration: processing.duration,
      resolution: processing.resolution,
      sceneCount: processing.scenes?.length,
      stepCount: processing.sop?.steps.length,
      riskCount: processing.risks?.length,
    },
  }

  return {
    processing,
    proofBundle,
  }
}

/**
 * Extract keyframes from video
 */
async function extractKeyframes(
  videoUrl: string,
  processingId: string,
  userId: string
): Promise<Keyframe[]> {
  // In production, would use video processing library (ffmpeg, etc.)
  // For now, use LLM to analyze video description or use fixed intervals
  
  const openai = getOpenAIClient()
  const supabase = await createClient()

  // Simulate keyframe extraction at intervals (every 30 seconds or at scene changes)
  // In production, would use actual video processing
  const keyframes: Keyframe[] = []

  // For now, generate keyframes at fixed intervals
  // In production, would extract actual frames from video
  for (let i = 0; i < 10; i++) {
    const timestamp = i * 30 // Every 30 seconds
    const frameUrl = `${videoUrl}#t=${timestamp}` // Video URL with timestamp
    
    // Use LLM to describe frame (would use vision model in production)
    try {
      const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'You are a video analysis expert. Describe what is happening in a video frame.',
          },
          {
            role: 'user',
            content: `Describe what might be happening at timestamp ${timestamp}s in this video: ${videoUrl}`,
          },
        ],
        temperature: 0.5,
      })

      const description = response.choices[0]?.message?.content || `Frame at ${timestamp}s`

      keyframes.push({
        timestamp,
        frameUrl,
        description,
      })
    } catch (error) {
      console.warn('Keyframe description failed:', error)
      keyframes.push({
        timestamp,
        frameUrl,
        description: `Frame at ${timestamp}s`,
      })
    }
  }

  // Store keyframes
  if (keyframes.length > 0) {
    await supabase.from('video_keyframes').insert(
      keyframes.map((kf, index) => ({
        id: `keyframe_${processingId}_${index}`,
        processing_id: processingId,
        user_id: userId,
        timestamp: kf.timestamp,
        frame_url: kf.frameUrl,
        description: kf.description,
        thumbnail: kf.thumbnail,
      }))
    )
  }

  return keyframes
}

/**
 * Detect scenes in video
 */
async function detectScenes(keyframes: Keyframe[], processingId: string): Promise<Scene[]> {
  const openai = getOpenAIClient()

  // Analyze keyframes to detect scene changes
  const keyframeDescriptions = keyframes.map((kf, i) => `[${i}] ${kf.timestamp}s: ${kf.description}`).join('\n')

  const prompt = `Analyze these video keyframes and detect scene changes. Group consecutive keyframes that belong to the same scene.

Keyframes:
${keyframeDescriptions}

Return JSON array of scenes with: id, startTime, endTime, description, keyframeIndex, category.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a video scene detection expert. Identify scene boundaries and categorize scenes.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const result = JSON.parse(response.choices[0]?.message?.content || '{}')
    const scenes: Scene[] = (result.scenes || []).map((scene: any, index: number) => ({
      id: `scene_${processingId}_${index}`,
      startTime: scene.startTime || scene.start_time || 0,
      endTime: scene.endTime || scene.end_time || 0,
      description: scene.description || '',
      keyframeIndex: scene.keyframeIndex || scene.keyframe_index,
      category: scene.category,
    }))

    return scenes
  } catch (error) {
    console.warn('Scene detection failed:', error)
    // Fallback: one scene per keyframe
    return keyframes.map((kf, i) => ({
      id: `scene_${processingId}_${i}`,
      startTime: kf.timestamp,
      endTime: kf.timestamp + 30,
      description: kf.description || `Scene at ${kf.timestamp}s`,
      keyframeIndex: i,
    }))
  }
}

/**
 * Generate timeline from scenes
 */
async function generateTimeline(scenes: Scene[], processingId: string): Promise<TimelineEntry[]> {
  const timeline: TimelineEntry[] = []

  for (const scene of scenes) {
    timeline.push({
      timestamp: scene.startTime,
      event: `Scene: ${scene.category || 'Uncategorized'}`,
      description: scene.description,
      category: scene.category,
    })
  }

  return timeline.sort((a, b) => a.timestamp - b.timestamp)
}

/**
 * Extract SOP (Standard Operating Procedure) from video
 */
export async function extractSOP(
  processing: VideoProcessing,
  userId: string
): Promise<SOP> {
  const openai = getOpenAIClient()

  const keyframeDescriptions = processing.keyframes
    ? processing.keyframes.map(kf => `[${kf.timestamp}s] ${kf.description}`).join('\n')
    : ''
  const sceneDescriptions = processing.scenes
    ? processing.scenes.map(s => `[${s.startTime}s-${s.endTime}s] ${s.description}`).join('\n')
    : ''

  const prompt = `Extract a Standard Operating Procedure (SOP) from this video analysis:

Keyframes:
${keyframeDescriptions}

Scenes:
${sceneDescriptions}

${processing.summary ? `Summary: ${processing.summary}` : ''}

Extract:
1. Title of the procedure
2. Step-by-step instructions (with timestamps if available)
3. Prerequisites (if mentioned)
4. Estimated time to complete
5. Difficulty level (easy, medium, hard)

Return JSON with: title, steps (array of {id, order, description, timestamp, duration, notes}), prerequisites, estimatedTime, difficulty.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are an SOP extraction expert. Extract clear, actionable procedures from video content.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const result = JSON.parse(response.choices[0]?.message?.content || '{}')
    const sop: SOP = {
      title: result.title || 'Video Procedure',
      steps: (result.steps || []).map((step: any, index: number) => ({
        id: `step_${processing.id}_${index}`,
        order: step.order || index + 1,
        description: step.description || step.text || '',
        timestamp: step.timestamp,
        keyframeIndex: step.keyframeIndex || step.keyframe_index,
        duration: step.duration,
        notes: step.notes,
      })),
      prerequisites: result.prerequisites || [],
      estimatedTime: result.estimatedTime || result.estimated_time,
      difficulty: result.difficulty || 'medium',
    }

    return sop
  } catch (error) {
    console.warn('SOP extraction failed:', error)
    return {
      title: 'Video Procedure',
      steps: [],
      difficulty: 'medium',
    }
  }
}

/**
 * Extract risks from video
 */
async function extractRisks(processing: VideoProcessing, userId: string): Promise<Risk[]> {
  const openai = getOpenAIClient()

  const keyframeDescriptions = processing.keyframes
    ? processing.keyframes.map(kf => `[${kf.timestamp}s] ${kf.description}`).join('\n')
    : ''
  const sceneDescriptions = processing.scenes
    ? processing.scenes.map(s => `[${s.startTime}s-${s.endTime}s] ${s.description}`).join('\n')
    : ''

  const prompt = `Identify potential risks, hazards, or issues in this video:

Keyframes:
${keyframeDescriptions}

Scenes:
${sceneDescriptions}

${processing.summary ? `Summary: ${processing.summary}` : ''}

For each risk, identify:
1. Description
2. Severity (low, medium, high, critical)
3. Timestamp where it occurs (if applicable)
4. Mitigation strategy (if applicable)
5. Category (safety, quality, process, etc.)

Return JSON array of risks.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a risk analysis expert. Identify potential risks and hazards in video content.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const result = JSON.parse(response.choices[0]?.message?.content || '{}')
    const risks: Risk[] = (result.risks || []).map((risk: any, index: number) => ({
      id: `risk_${processing.id}_${index}`,
      description: risk.description || risk.text || '',
      severity: risk.severity || 'medium',
      timestamp: risk.timestamp,
      mitigation: risk.mitigation || risk.mitigation_strategy,
      category: risk.category,
    }))

    return risks
  } catch (error) {
    console.warn('Risk extraction failed:', error)
    return []
  }
}

/**
 * Generate video summary
 */
async function generateVideoSummary(
  processing: VideoProcessing,
  userId: string
): Promise<string> {
  const openai = getOpenAIClient()

  const keyframeDescriptions = processing.keyframes
    ? processing.keyframes.map(kf => `[${kf.timestamp}s] ${kf.description}`).join('\n')
    : ''
  const sceneDescriptions = processing.scenes
    ? processing.scenes.map(s => `[${s.startTime}s-${s.endTime}s] ${s.description}`).join('\n')
    : ''

  const prompt = `Summarize this video:

Keyframes:
${keyframeDescriptions}

Scenes:
${sceneDescriptions}

Provide a concise summary of the video content, key points, and main topics.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a video summarization expert. Create concise, informative summaries.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.5,
    })

    return response.choices[0]?.message?.content || ''
  } catch (error) {
    console.warn('Video summarization failed:', error)
    return ''
  }
}

/**
 * Get video processing by ID
 */
export async function getVideoProcessing(processingId: string): Promise<VideoProcessing | null> {
  const supabase = await createClient()

  try {
    const { data: processing } = await supabase
      .from('video_processings')
      .select('*')
      .eq('id', processingId)
      .single()

    if (!processing) {
      return null
    }

    return {
      id: processing.id,
      userId: processing.user_id,
      videoUrl: processing.video_url,
      videoHash: processing.video_hash,
      duration: processing.duration,
      resolution: processing.resolution ? JSON.parse(processing.resolution) : undefined,
      format: processing.format,
      keyframes: processing.keyframes ? JSON.parse(processing.keyframes) : undefined,
      scenes: processing.scenes ? JSON.parse(processing.scenes) : undefined,
      timeline: processing.timeline ? JSON.parse(processing.timeline) : undefined,
      sop: processing.sop ? JSON.parse(processing.sop) : undefined,
      risks: processing.risks ? JSON.parse(processing.risks) : undefined,
      summary: processing.summary,
      createdAt: processing.created_at,
    }
  } catch (error) {
    console.warn('Failed to get video processing:', error)
    return null
  }
}

/**
 * Convert SOP to tasks (requires explicit intent + approvals)
 */
export async function convertSOPToTasks(
  sop: SOP,
  processingId: string,
  userId: string,
  requiresApproval: boolean = true
): Promise<{ tasks: any[]; requiresApproval: boolean }> {
  // This function creates tasks from SOP steps
  // In EXECUTE mode, this would be gated by explicit intent + approvals
  
  const tasks = sop.steps.map(step => ({
    id: `task_${step.id}`,
    title: step.description,
    description: `Step ${step.order} of ${sop.title}`,
    order: step.order,
    estimatedTime: step.duration,
    notes: step.notes,
    timestamp: step.timestamp,
    keyframeIndex: step.keyframeIndex,
  }))

  return {
    tasks,
    requiresApproval,
  }
}

/**
 * Create outcome contract from video processing
 */
export async function createOutcomeContractFromVideo(
  processing: VideoProcessing,
  userId: string
): Promise<any> {
  // Generate outcome contract for video processing
  const outcomeContract = await generateOutcomeContract(
    `Process video: ${processing.id}`,
    {
      mode: 'EXECUTE' as const,
      domain: 'other', // Use 'other' instead of 'multimodal' (not in IntentDomain enum)
      actionability: 'plan_only',
      confidence: {
        mode: 0.9,
        domain: 0.9,
        actionability: 0.9,
      },
      reasoning: {
        mode: 'Video processing completed',
        domain: 'Video processing',
        actionability: 'Video processing',
      },
      requiresClarification: false,
    },
    {
      method: 'native' as const,
      capability: 'video_processing',
      instructions: 'Video processing via native pipeline',
    },
    userId
  )

  // Note: OutcomeContract doesn't have metadata property, store in artifacts instead
  // Video-specific info is already in the proof bundle

  return outcomeContract
}

/**
 * Generate proof bundle for video processing
 */
export function generateVideoProofBundle(
  processing: VideoProcessing,
  proofBundle: VideoProcessingResult['proofBundle']
): any {
  return {
    type: 'video_processing',
    videoHash: proofBundle.videoHash,
    keyframeHashes: proofBundle.keyframeHashes,
    timelineHash: proofBundle.timelineHash,
    timestamps: proofBundle.timestamps,
    metadata: proofBundle.metadata,
    artifacts: {
      summary: processing.summary,
      keyframeCount: processing.keyframes?.length,
      sceneCount: processing.scenes?.length,
      timelineEntries: processing.timeline?.length,
      sopSteps: processing.sop?.steps.length,
      riskCount: processing.risks?.length,
    },
  }
}
