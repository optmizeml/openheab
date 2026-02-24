/**
 * Twilio TwiML Endpoint
 * 
 * PHASE 5: Returns TwiML XML for phone calls
 */

import { NextRequest, NextResponse } from 'next/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const message = searchParams.get('message') || 'Hello, this is a call from ExecuteOS.'
  const record = searchParams.get('record') === 'true'

  // Generate TwiML XML
  const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  ${record ? '<Record maxLength="300" />' : ''}
  <Say voice="alice">${escapeXml(message)}</Say>
  <Pause length="2"/>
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
