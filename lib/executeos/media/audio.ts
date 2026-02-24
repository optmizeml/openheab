/**
 * Audio Processing Pipeline
 * 
 * PHASE 16 — MULTIMODAL PIPELINE (AUDIO)
 * 
 * Audio ingestion:
 * - Upload audio -> transcribe -> diarize -> summarize -> extract action items
 * - Integrate into Outcome Contracts + Proof Engine
 * - In EXECUTE: action items may become tasks, gated by explicit intent + approvals
 */

import { createClient } from '@/lib/supabase/server'
import { generateOutcomeContract } from '../outcome-contracts'
import { type RouterOutput } from '../router'
import { getOpenAIClient } from '@/lib/openai'
import crypto from 'crypto'

export interface AudioTranscript {
  id: string
  userId: string
  audioUrl: string
  audioHash: string
  transcript: string
  diarization?: SpeakerSegment[]
  summary?: string
  actionItems?: ActionItem[]
  duration?: number // seconds
  language?: string
  createdAt: string
}

export interface SpeakerSegment {
  speaker: string
  startTime: number // seconds
  endTime: number
  text: string
  confidence?: number
}

export interface ActionItem {
  id: string
  text: string
  speaker?: string
  timestamp?: number
  priority?: 'low' | 'medium' | 'high'
  assignedTo?: string
  dueDate?: string
  extractedAt: string
}

export interface AudioProcessingResult {
  transcript: AudioTranscript
  proofBundle: {
    transcriptHash: string
    audioHash: string
    timestamps: {
      uploaded: string
      transcribed: string
      processed: string
    }
    metadata: {
      duration?: number
      language?: string
      speakerCount?: number
    }
  }
}

/**
 * Transcribe audio file
 */
export async function transcribeAudio(
  audioUrl: string,
  userId: string,
  options?: {
    language?: string
    diarize?: boolean
  }
): Promise<AudioTranscript> {
  const openai = getOpenAIClient()
  const supabase = await createClient()

  // Download audio file (would need to implement file download from URL)
  // For now, assume audioUrl is accessible
  const audioBuffer = await fetch(audioUrl).then(r => r.arrayBuffer())
  const audioHash = crypto.createHash('sha256').update(Buffer.from(audioBuffer)).digest('hex')

  // Transcribe using OpenAI Whisper API
  const transcription = await openai.audio.transcriptions.create({
    file: new File([Buffer.from(audioBuffer)], 'audio.mp3', { type: 'audio/mpeg' }),
    model: 'whisper-1',
    language: options?.language,
    response_format: 'verbose_json',
    timestamp_granularities: ['segment'],
  })

  const transcriptId = `transcript_${Date.now()}_${Math.random().toString(36).substring(7)}`
  const transcript: AudioTranscript = {
    id: transcriptId,
    userId,
    audioUrl,
    audioHash,
    transcript: transcription.text,
    duration: transcription.duration,
    language: transcription.language,
    createdAt: new Date().toISOString(),
  }

  // Store transcript
  await supabase.from('audio_transcripts').insert({
    id: transcript.id,
    user_id: userId,
    audio_url: audioUrl,
    audio_hash: audioHash,
    transcript: transcription.text,
    duration: transcription.duration,
    language: transcription.language,
    created_at: transcript.createdAt,
  })

  // Diarize if requested
  if (options?.diarize) {
    const diarization = await diarizeTranscript(transcription.text, transcription.segments || [])
    transcript.diarization = diarization

    // Update transcript with diarization
    await supabase
      .from('audio_transcripts')
      .update({ diarization: JSON.stringify(diarization) })
      .eq('id', transcriptId)
  }

  return transcript
}

/**
 * Diarize transcript (identify speakers)
 */
async function diarizeTranscript(
  transcript: string,
  segments: Array<{ start: number; end: number; text: string }>
): Promise<SpeakerSegment[]> {
  // For now, use LLM to identify speaker changes
  // In production, would use specialized diarization service
  const openai = getOpenAIClient()

  const prompt = `Analyze this transcript and identify speaker segments. For each segment, identify:
1. Speaker label (Speaker 1, Speaker 2, etc.)
2. Start and end times
3. Text spoken

Transcript:
${transcript}

Segments with timestamps:
${segments.map(s => `[${s.start}s - ${s.end}s] ${s.text}`).join('\n')}

Return JSON array of speaker segments with: speaker, startTime, endTime, text, confidence.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a speaker diarization expert. Analyze transcripts and identify speaker segments.',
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
    return result.segments || []
  } catch (error) {
    console.warn('Diarization failed, returning single speaker:', error)
    // Fallback: single speaker
    return segments.map(s => ({
      speaker: 'Speaker 1',
      startTime: s.start,
      endTime: s.end,
      text: s.text,
      confidence: 0.8,
    }))
  }
}

/**
 * Summarize transcript
 */
export async function summarizeTranscript(
  transcript: AudioTranscript
): Promise<string> {
  const openai = getOpenAIClient()

  const prompt = `Summarize this audio transcript:

${transcript.transcript}

${transcript.diarization ? `\nSpeaker segments:\n${transcript.diarization.map(s => `[${s.speaker}] ${s.text}`).join('\n')}` : ''}

Provide a concise summary of the key points discussed.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a meeting summarization expert. Create concise, actionable summaries.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.5,
    })

    const summary = response.choices[0]?.message?.content || ''
    
    // Update transcript with summary
    const supabase = await createClient()
    await supabase
      .from('audio_transcripts')
      .update({ summary })
      .eq('id', transcript.id)

    return summary
  } catch (error) {
    console.warn('Summarization failed:', error)
    return ''
  }
}

/**
 * Extract action items from transcript
 */
export async function extractActionItems(
  transcript: AudioTranscript
): Promise<ActionItem[]> {
  const openai = getOpenAIClient()

  const prompt = `Extract action items from this audio transcript:

${transcript.transcript}

${transcript.diarization ? `\nSpeaker segments:\n${transcript.diarization.map(s => `[${s.speaker} @ ${s.startTime}s] ${s.text}`).join('\n')}` : ''}

For each action item, identify:
1. The action text
2. Who mentioned it (speaker)
3. When it was mentioned (timestamp)
4. Priority (low, medium, high)
5. Assigned to (if mentioned)
6. Due date (if mentioned)

Return JSON array of action items.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are an action item extraction expert. Extract clear, actionable items from transcripts.',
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
    const actionItems: ActionItem[] = (result.actionItems || []).map((item: any, index: number) => ({
      id: `action_${transcript.id}_${index}`,
      text: item.text || item.action || '',
      speaker: item.speaker,
      timestamp: item.timestamp || item.startTime,
      priority: item.priority || 'medium',
      assignedTo: item.assignedTo || item.assigned_to,
      dueDate: item.dueDate || item.due_date,
      extractedAt: new Date().toISOString(),
    }))

    // Store action items
    if (actionItems.length > 0) {
      const supabase = await createClient()
      await supabase.from('audio_action_items').insert(
        actionItems.map(item => ({
          id: item.id,
          transcript_id: transcript.id,
          user_id: transcript.userId,
          text: item.text,
          speaker: item.speaker,
          timestamp: item.timestamp,
          priority: item.priority,
          assigned_to: item.assignedTo,
          due_date: item.dueDate,
          extracted_at: item.extractedAt,
        }))
      )
    }

    // Update transcript with action items
    const supabase = await createClient()
    await supabase
      .from('audio_transcripts')
      .update({ action_items: JSON.stringify(actionItems) })
      .eq('id', transcript.id)

    return actionItems
  } catch (error) {
    console.warn('Action item extraction failed:', error)
    return []
  }
}

/**
 * Process audio: transcribe, diarize, summarize, extract action items
 */
export async function processAudio(
  audioUrl: string,
  userId: string,
  options?: {
    language?: string
    diarize?: boolean
    summarize?: boolean
    extractActionItems?: boolean
  }
): Promise<AudioProcessingResult> {
  const uploadedAt = new Date().toISOString()

  // Step 1: Transcribe
  const transcript = await transcribeAudio(audioUrl, userId, {
    language: options?.language,
    diarize: options?.diarize,
  })
  const transcribedAt = new Date().toISOString()

  // Step 2: Summarize (if requested)
  if (options?.summarize) {
    transcript.summary = await summarizeTranscript(transcript)
  }

  // Step 3: Extract action items (if requested)
  if (options?.extractActionItems) {
    transcript.actionItems = await extractActionItems(transcript)
  }

  const processedAt = new Date().toISOString()

  // Generate transcript hash
  const transcriptHash = crypto
    .createHash('sha256')
    .update(transcript.transcript)
    .digest('hex')

  // Create proof bundle
  const proofBundle = {
    transcriptHash,
    audioHash: transcript.audioHash,
    timestamps: {
      uploaded: uploadedAt,
      transcribed: transcribedAt,
      processed: processedAt,
    },
    metadata: {
      duration: transcript.duration,
      language: transcript.language,
      speakerCount: transcript.diarization
        ? new Set(transcript.diarization.map(s => s.speaker)).size
        : undefined,
    },
  }

  return {
    transcript,
    proofBundle,
  }
}

/**
 * Create outcome contract from audio action items
 */
export async function createOutcomeContractFromAudio(
  transcript: AudioTranscript,
  actionItems: ActionItem[],
  userId: string
): Promise<any> {
  // Generate outcome contract for audio processing
  const outcomeContract = await generateOutcomeContract(
    `Process audio transcript: ${transcript.id}`,
    {
      mode: 'EXECUTE' as const,
      domain: 'other', // Use 'other' instead of 'multimodal' (not in IntentDomain enum)
      actionability: 'plan_only' as const,
      confidence: {
        mode: 0.9,
        domain: 0.9,
        actionability: 0.9,
      },
      requiresClarification: false,
      reasoning: {
        mode: 'Audio processing completed',
        domain: 'Audio processing',
        actionability: 'Audio processing',
      },
    } as RouterOutput,
    {
      method: 'native' as const,
      capability: 'audio_processing',
      instructions: 'Audio processing via native pipeline',
    },
    userId
  )

  // Note: OutcomeContract doesn't have metadata property
  // Audio-specific info can be stored in artifacts if needed

  return outcomeContract
}

/**
 * Generate proof bundle for audio processing
 */
export function generateAudioProofBundle(
  transcript: AudioTranscript,
  actionItems: ActionItem[]
): any {
  const transcriptHash = crypto
    .createHash('sha256')
    .update(transcript.transcript)
    .digest('hex')

  return {
    type: 'audio_processing',
    transcriptHash,
    audioHash: transcript.audioHash,
    timestamps: {
      uploaded: transcript.createdAt,
      processed: new Date().toISOString(),
    },
    metadata: {
      duration: transcript.duration,
      language: transcript.language,
      speakerCount: transcript.diarization
        ? new Set(transcript.diarization.map(s => s.speaker)).size
        : undefined,
      actionItemCount: actionItems.length,
    },
    artifacts: {
      transcript: transcript.transcript.substring(0, 1000), // First 1000 chars
      summary: transcript.summary,
      actionItems: actionItems.map(item => ({
        id: item.id,
        text: item.text,
        priority: item.priority,
        timestamp: item.timestamp,
      })),
    },
  }
}

/**
 * Get transcript by ID
 */
export async function getTranscript(transcriptId: string): Promise<AudioTranscript | null> {
  const supabase = await createClient()

  try {
    const { data: transcript } = await supabase
      .from('audio_transcripts')
      .select('*')
      .eq('id', transcriptId)
      .single()

    if (!transcript) {
      return null
    }

    return {
      id: transcript.id,
      userId: transcript.user_id,
      audioUrl: transcript.audio_url,
      audioHash: transcript.audio_hash,
      transcript: transcript.transcript,
      diarization: transcript.diarization ? JSON.parse(transcript.diarization) : undefined,
      summary: transcript.summary,
      actionItems: transcript.action_items ? JSON.parse(transcript.action_items) : undefined,
      duration: transcript.duration,
      language: transcript.language,
      createdAt: transcript.created_at,
    }
  } catch (error) {
    console.warn('Failed to get transcript:', error)
    return null
  }
}

/**
 * Get action items for transcript
 */
export async function getActionItemsForTranscript(
  transcriptId: string
): Promise<ActionItem[]> {
  const supabase = await createClient()

  try {
    const { data: items } = await supabase
      .from('audio_action_items')
      .select('*')
      .eq('transcript_id', transcriptId)
      .order('timestamp', { ascending: true })

    if (!items) {
      return []
    }

    return items.map(item => ({
      id: item.id,
      text: item.text,
      speaker: item.speaker,
      timestamp: item.timestamp,
      priority: item.priority,
      assignedTo: item.assigned_to,
      dueDate: item.due_date,
      extractedAt: item.extracted_at,
    }))
  } catch (error) {
    console.warn('Failed to get action items:', error)
    return []
  }
}
