export const dynamic = 'force-dynamic'
/**
 * Audio Upload API
 * 
 * PHASE 16 — MULTIMODAL PIPELINE (AUDIO)
 * 
 * Handles audio file uploads and initiates processing
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { processAudio } from '@/lib/executeos/media/audio'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const runtime = 'nodejs'
export const maxDuration = 300 // 5 minutes for processing

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const formData = await request.formData()
    const file = formData.get('file') as File

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    // Validate file type
    const allowedTypes = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/m4a', 'audio/webm']
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json({ error: 'Invalid file type' }, { status: 400 })
    }

    // Validate file size (max 25MB for audio)
    const maxSize = 25 * 1024 * 1024 // 25MB
    if (file.size > maxSize) {
      return NextResponse.json({ error: 'File too large (max 25MB)' }, { status: 400 })
    }

    // Upload to Supabase Storage
    const fileExt = file.name.split('.').pop()
    const fileName = `${user.id}/${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`
    const fileBuffer = Buffer.from(await file.arrayBuffer())

    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('audio-uploads')
      .upload(fileName, fileBuffer, {
        contentType: file.type,
        upsert: false,
      })

    if (uploadError) {
      console.error('Upload error:', uploadError)
      return NextResponse.json({ error: 'Upload failed' }, { status: 500 })
    }

    // Get public URL
    const {
      data: { publicUrl },
    } = supabase.storage.from('audio-uploads').getPublicUrl(fileName)

    // Process audio (transcribe, diarize, summarize, extract action items)
    const options = {
      diarize: formData.get('diarize') === 'true',
      summarize: formData.get('summarize') !== 'false', // Default true
      extractActionItems: formData.get('extractActionItems') !== 'false', // Default true
      language: formData.get('language') as string | undefined,
    }

    const result = await processAudio(publicUrl, user.id, options)

    return NextResponse.json({
      transcriptId: result.transcript.id,
      transcript: result.transcript.transcript,
      summary: result.transcript.summary,
      actionItems: result.transcript.actionItems,
      proofBundle: result.proofBundle,
    })
  } catch (error: any) {
    console.error('Audio upload error:', error)
    return NextResponse.json(
      { error: error.message || 'Processing failed' },
      { status: 500 }
    )
  }
}
