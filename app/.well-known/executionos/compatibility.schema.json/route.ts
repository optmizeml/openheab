/**
 * JSON Schema endpoint for compatibility response
 */

import { NextResponse } from 'next/server'
import { readFileSync } from 'fs'
import { join } from 'path'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const
export const dynamic = 'force-dynamic'

export async function GET() {
  const schemaPath = join(process.cwd(), 'public/.well-known/executionos/compatibility.schema.json')
  const schema = JSON.parse(readFileSync(schemaPath, 'utf-8'))
  
  return NextResponse.json(schema, {
    headers: {
      'Content-Type': 'application/schema+json',
      'Cache-Control': 'public, max-age=86400',
    },
  })
}
