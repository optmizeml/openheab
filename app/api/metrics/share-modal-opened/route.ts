/**
 * V5.2 — Track share modal opened. Client-side only.
 */

import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  // Silently succeed - metrics can be tracked client-side via growth_events if orgId available
  return NextResponse.json({ ok: true })
}
