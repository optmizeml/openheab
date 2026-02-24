export const dynamic = 'force-dynamic'
/**
 * Proof Bundle Export API
 * 
 * Exports proof bundles as Markdown or JSON
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { exportProofBundleAsMarkdown, exportProofBundleAsJSON } from '@/lib/executeos/proofs/exporter'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const runId = searchParams.get('runId')
    const format = searchParams.get('format') || 'markdown'

    if (!runId) {
      return NextResponse.json({ error: 'runId is required' }, { status: 400 })
    }

    // Verify ownership
    const { data: run } = await supabase
      .from('runs')
      .select('user_id')
      .eq('id', runId)
      .single()

    if (!run || run.user_id !== user.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
    }

    // Export based on format
    let exportResult
    if (format === 'json') {
      exportResult = await exportProofBundleAsJSON(runId, {
        includeScreenshots: true,
        includeDomSnapshots: false,
        includeMetadata: true,
        watermark: true,
      })
    } else {
      exportResult = await exportProofBundleAsMarkdown(runId, {
        includeScreenshots: true,
        includeDomSnapshots: false,
        includeMetadata: true,
        watermark: true,
      })
    }

    const content = typeof exportResult.content === 'string' 
      ? exportResult.content 
      : Buffer.from(exportResult.content).toString('utf-8')
    
    return new NextResponse(content, {
      headers: {
        'Content-Type': exportResult.mimeType,
        'Content-Disposition': `attachment; filename="${exportResult.filename}"`,
      },
    })
  } catch (error: any) {
    console.error('[ProofExport] Error:', error)
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 })
  }
}
