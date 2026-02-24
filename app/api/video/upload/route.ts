export const dynamic = 'force-dynamic'
/**
 * Video Upload API
 * 
 * PHASE 17 — MULTIMODAL PIPELINE (VIDEO)
 * 
 * Handles video file uploads and initiates processing
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { processVideo } from '@/lib/executeos/media/video'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const runtime = 'nodejs'
export const maxDuration = 600 // 10 minutes for processing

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
    const allowedTypes = ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-msvideo']
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json({ error: 'Invalid file type' }, { status: 400 })
    }

    // Validate file size (max 100MB for video)
    const maxSize = 100 * 1024 * 1024 // 100MB
    if (file.size > maxSize) {
      return NextResponse.json({ error: 'File too large (max 100MB)' }, { status: 400 })
    }

    // Upload to Supabase Storage
    const fileExt = file.name.split('.').pop()
    const fileName = `${user.id}/${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`
    const fileBuffer = Buffer.from(await file.arrayBuffer())

    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('video-uploads')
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
    } = supabase.storage.from('video-uploads').getPublicUrl(fileName)

    // Process video
    const options = {
      extractKeyframes: formData.get('extractKeyframes') !== 'false', // Default true
      detectScenes: formData.get('detectScenes') !== 'false', // Default true
      generateTimeline: formData.get('generateTimeline') !== 'false', // Default true
      extractSOP: formData.get('extractSOP') !== 'false', // Default true
      extractRisks: formData.get('extractRisks') !== 'false', // Default true
    }

    const result = await processVideo(publicUrl, user.id, options)

    return NextResponse.json({
      processingId: result.processing.id,
      summary: result.processing.summary,
      keyframes: result.processing.keyframes,
      scenes: result.processing.scenes,
      timeline: result.processing.timeline,
      sop: result.processing.sop,
      risks: result.processing.risks,
      proofBundle: result.proofBundle,
    })
  } catch (error: any) {
    console.error('Video upload error:', error)
    return NextResponse.json(
      { error: error.message || 'Processing failed' },
      { status: 500 }
    )
  }
}
