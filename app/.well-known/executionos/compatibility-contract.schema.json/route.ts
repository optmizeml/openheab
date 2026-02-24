import { NextResponse } from 'next/server'
import { readFileSync } from 'fs'
import { join } from 'path'

export const dynamic = 'force-static'

export async function GET() {
  const schemaPath = join(process.cwd(), 'public/.well-known/executionos/compatibility-contract.schema.json')
  const schema = JSON.parse(readFileSync(schemaPath, 'utf-8'))
  
  return NextResponse.json(schema, {
    headers: {
      'Content-Type': 'application/schema+json',
      'Cache-Control': 'public, max-age=86400',
    },
  })
}
