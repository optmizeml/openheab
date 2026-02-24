import { NextRequest, NextResponse } from 'next/server'
import { trackIncidentShare } from '@/lib/distribution/incident-pages'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { publicToken } = body as { publicToken?: string }
    if (!publicToken || typeof publicToken !== 'string') {
      return NextResponse.json({ error: 'Missing publicToken' }, { status: 400 })
    }
    await trackIncidentShare(publicToken)
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Incident share track error:', error)
    return NextResponse.json({ error: 'Failed to track' }, { status: 500 })
  }
}
