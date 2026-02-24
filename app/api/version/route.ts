/**
 * Version endpoint — returns git sha + build time for deploy verification.
 */

import { NextResponse } from 'next/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET() {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA || process.env.VITE_GIT_COMMIT_SHA || process.env.GIT_COMMIT_SHA || 'unknown'
  const buildTime = process.env.BUILD_TIME || process.env.VERCEL_BUILD_COMPLETED_AT || new Date().toISOString()
  return NextResponse.json({
    version: process.env.npm_package_version || '0.1.0',
    sha: sha.substring(0, 12),
    buildTime,
  })
}
