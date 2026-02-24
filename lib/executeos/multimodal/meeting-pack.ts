/**
 * Meeting Pack - PHASE 3
 * 
 * Meeting recording -> Tasks + Follow-ups + Calendar + Doc
 * 
 * Complete multimodal pack that processes meeting recordings and:
 * 1. Extracts tasks
 * 2. Creates follow-ups
 * 3. Adds calendar events
 * 4. Generates meeting notes document
 */

import { analyzeAudio, type AudioAnalysis } from '../audio-intelligence'
import { processDocumentAndExtractTasks, type DocumentTask } from './document-pipeline'
import { createClient } from '@/lib/supabase/server'
import { generateOutcomeContract } from '../outcome-contracts'
import { generateProofSummary, type ProofSummary } from '../proof-engine'

export interface MeetingPackResult {
  meetingId: string
  transcription: string
  summary: string
  tasks: DocumentTask[]
  followUps: DocumentTask[]
  calendarEvents: Array<{
    title: string
    startTime: string
    endTime?: string
    attendees?: string[]
    description?: string
  }>
  meetingNotes: {
    content: string
    format: 'markdown' | 'docx' | 'pdf'
  }
  proofBundle: ProofSummary
}

/**
 * Process meeting recording and generate complete pack
 */
export async function processMeetingRecording(
  audio: {
    url?: string
    buffer?: Buffer
    mimeType?: string
  },
  userId: string,
  options?: {
    createCalendarEvents?: boolean
    createFollowUps?: boolean
    generateNotes?: boolean
  }
): Promise<MeetingPackResult> {
  const meetingId = `meeting_${Date.now()}_${Math.random().toString(36).substring(7)}`
  
  // Analyze audio
  const audioAnalysis = await analyzeAudio({
    audioUrl: audio.url,
    audioBuffer: audio.buffer,
    mimeType: audio.mimeType,
    includeTimestamps: true,
    speakerDiarization: true,
  })

  // Extract tasks and follow-ups
  const documentResult = await processDocumentAndExtractTasks(
    {
      type: 'audio',
      content: audioAnalysis.transcription.text,
      url: audio.url,
      metadata: {
        mimeType: audio.mimeType,
      },
    },
    userId,
    'Process meeting recording and extract action items'
  )

  // Separate tasks and follow-ups
  const tasks = documentResult.extractedTasks.filter(t => t.type === 'action')
  const followUps = documentResult.extractedTasks.filter(t => t.type === 'follow_up')

  // Extract calendar events
  const calendarEvents = await extractCalendarEvents(audioAnalysis, userId)

  // Generate meeting notes
  const meetingNotes = await generateMeetingNotes(audioAnalysis, userId)

  // Generate proof bundle with audio proof anchor
  const proofBundle = generateProofSummary(
    meetingId,
    {
      class: 'native_execution',
      executionPath: {
        method: 'mixed',
        steps: [
          ...tasks.map(t => ({ action: t.description })),
          ...followUps.map(f => ({ action: f.description })),
          ...calendarEvents.map(e => ({ action: `Create calendar event: ${e.title}` })),
          { action: 'Generate meeting notes' },
        ],
      },
    } as any,
    documentResult.outcomeContract,
    undefined, // events
    {
      proofAnchors: [
        {
          type: 'audio',
          value: audio.url || 'audio_buffer',
          timestamp: new Date().toISOString(),
          description: 'Source meeting recording',
          metadata: {
            mimeType: audio.mimeType,
            duration: audioAnalysis.transcription.duration,
          },
        },
        {
          type: 'document',
          value: audioAnalysis.transcription.text.substring(0, 100),
          timestamp: new Date().toISOString(),
          description: 'Meeting transcription',
        },
      ],
    }
  )

  // Store meeting pack
  await storeMeetingPack(meetingId, userId, {
    transcription: audioAnalysis.transcription.text,
    summary: audioAnalysis.summary,
    tasks,
    followUps,
    calendarEvents,
    meetingNotes,
  })

  return {
    meetingId,
    transcription: audioAnalysis.transcription.text,
    summary: audioAnalysis.summary,
    tasks,
    followUps: options?.createFollowUps !== false ? followUps : [],
    calendarEvents: options?.createCalendarEvents !== false ? calendarEvents : [],
    meetingNotes: options?.generateNotes !== false ? meetingNotes : { content: '', format: 'markdown' },
    proofBundle,
  }
}

/**
 * Extract calendar events from audio analysis
 */
async function extractCalendarEvents(
  analysis: AudioAnalysis,
  userId: string
): Promise<MeetingPackResult['calendarEvents']> {
  const openai = await import('@/lib/openai').then(m => m.getOpenAIClient())
  const events: MeetingPackResult['calendarEvents'] = []

  const prompt = `Extract calendar events from this meeting transcription:

${analysis.transcription.text}

Extract:
1. Event titles
2. Start times (with dates)
3. End times (if mentioned)
4. Attendees (if mentioned)
5. Descriptions

Return JSON array of events.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const result = JSON.parse(response.choices[0]?.message?.content || '{}')
    const extractedEvents = result.events || []

    for (const eventData of extractedEvents) {
      events.push({
        title: eventData.title || eventData.name,
        startTime: eventData.startTime || eventData.start,
        endTime: eventData.endTime || eventData.end,
        attendees: eventData.attendees || [],
        description: eventData.description,
      })
    }
  } catch (error) {
    console.warn('Calendar event extraction failed:', error)
  }

  return events
}

/**
 * Generate meeting notes
 */
async function generateMeetingNotes(
  analysis: AudioAnalysis,
  userId: string
): Promise<MeetingPackResult['meetingNotes']> {
  const openai = await import('@/lib/openai').then(m => m.getOpenAIClient())

  const prompt = `Generate comprehensive meeting notes from this transcription:

${analysis.transcription.text}

Summary: ${analysis.summary}
Key Points: ${analysis.keyPoints.join(', ')}
Topics: ${analysis.topics.join(', ')}

Format as markdown with:
1. Meeting Summary
2. Key Points
3. Action Items
4. Decisions Made
5. Next Steps`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.7,
      max_tokens: 2000,
    })

    return {
      content: response.choices[0]?.message?.content || '',
      format: 'markdown',
    }
  } catch (error) {
    console.warn('Meeting notes generation failed:', error)
    return {
      content: `# Meeting Notes\n\n${analysis.summary}\n\n## Key Points\n${analysis.keyPoints.map(p => `- ${p}`).join('\n')}`,
      format: 'markdown',
    }
  }
}

/**
 * Store meeting pack
 */
async function storeMeetingPack(
  meetingId: string,
  userId: string,
  data: {
    transcription: string
    summary: string
    tasks: DocumentTask[]
    followUps: DocumentTask[]
    calendarEvents: MeetingPackResult['calendarEvents']
    meetingNotes: MeetingPackResult['meetingNotes']
  }
): Promise<void> {
  const supabase = await createClient()

  try {
    await supabase.from('meeting_packs').insert({
      id: meetingId,
      user_id: userId,
      transcription: data.transcription,
      summary: data.summary,
      tasks: data.tasks,
      follow_ups: data.followUps,
      calendar_events: data.calendarEvents,
      meeting_notes: data.meetingNotes.content,
      notes_format: data.meetingNotes.format,
      created_at: new Date().toISOString(),
    })
  } catch (error) {
    console.warn('Failed to store meeting pack:', error)
  }
}
