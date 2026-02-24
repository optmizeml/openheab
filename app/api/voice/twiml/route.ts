/**
 * Twilio TwiML Endpoint - Enhanced
 * 
 * PHASE 1A: Returns TwiML XML with TTS, DTMF gathering, voicemail detection
 */

import { NextRequest, NextResponse } from 'next/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const script = searchParams.get('script') || 'Hello, this is a call from ExecuteOS.'
  const gatherDtmf = searchParams.get('gatherDtmf') === 'true'
  const dtmfMaxDigits = parseInt(searchParams.get('dtmfMaxDigits') || '10')
  const dtmfTimeout = parseInt(searchParams.get('dtmfTimeout') || '10')
  const detectVoicemail = searchParams.get('detectVoicemail') !== 'false'
  const record = searchParams.get('record') === 'true'
  const goalId = searchParams.get('goalId') || ''
  const runId = searchParams.get('runId') || ''
  const stepId = searchParams.get('stepId') || ''

  // Generate TwiML XML
  let twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>`

  // Record call if requested
  if (record) {
    twiml += `
  <Record 
    maxLength="300" 
    recordingStatusCallback="${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}/api/voice/recording-callback?goalId=${goalId}&runId=${runId}&stepId=${stepId}"
    recordingStatusCallbackMethod="POST"
  />`
  }

  // Play TTS script
  twiml += `
  <Say voice="alice">${escapeXml(script)}</Say>`

  // Gather DTMF input if requested
  if (gatherDtmf) {
    const gatherUrl = `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}/api/voice/dtmf-callback?goalId=${goalId}&runId=${runId}&stepId=${stepId}`
    twiml += `
  <Gather 
    action="${gatherUrl}"
    method="POST"
    numDigits="${dtmfMaxDigits}"
    timeout="${dtmfTimeout}"
    finishOnKey="#"
  >
    <Say voice="alice">Please enter your response using the keypad, then press pound.</Say>
  </Gather>`
  }

  // Voicemail detection (using silence detection)
  if (detectVoicemail) {
    twiml += `
  <Pause length="2"/>
  <Say voice="alice">If you would like to leave a message, please do so after the beep.</Say>
  <Record 
    maxLength="60"
    recordingStatusCallback="${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}/api/voice/voicemail-callback?goalId=${goalId}&runId=${runId}&stepId=${stepId}"
    recordingStatusCallbackMethod="POST"
    transcribe="true"
    transcribeCallback="${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}/api/voice/transcription-callback?goalId=${goalId}&runId=${runId}&stepId=${stepId}"
  />`
  }

  // Closing
  twiml += `
  <Pause length="1"/>
  <Say voice="alice">Thank you for your time. Goodbye.</Say>
</Response>`

  return new NextResponse(twiml, {
    headers: {
      'Content-Type': 'text/xml',
    },
  })
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}
