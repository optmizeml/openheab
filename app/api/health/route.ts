/**
 * PUBLIC HEALTH — Health check endpoint (no secrets)
 */

import { NextResponse } from 'next/server'

export const ROUTE_CLASS = 'INTERNAL_UI' as const // Health check endpoint (special exception in lint)
export const dynamic = 'force-dynamic'

export async function GET() {
  const version = process.env.NEXT_PUBLIC_VERSION || '1.0.0'
  
  return NextResponse.json({
    ok: true,
    version,
    timestamp: new Date().toISOString(),
  })
}
