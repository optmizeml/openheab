export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { parseLeadsFromCSV, parseLeadsFromText, importLeads } from '@/lib/executeos/leads'
import { emitEvent } from '@/lib/executeos/engine'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * Import leads for a goal
 * Supports CSV and paste formats
 */
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const goalId = params.id

    // Verify goal ownership
    const { data: goal, error: goalError } = await supabase
      .from('goals')
      .select('id, user_id')
      .eq('id', goalId)
      .eq('user_id', user.id)
      .single()

    if (goalError || !goal) {
      return NextResponse.json({ error: 'Goal not found' }, { status: 404 })
    }

    const body = await request.json()
    const { leadsText, isCSV } = body

    if (!leadsText) {
      return NextResponse.json({ error: 'Leads text is required' }, { status: 400 })
    }

    // Parse leads based on format
    let parsedLeads
    let source: 'csv' | 'paste' = 'paste'

    if (isCSV) {
      parsedLeads = parseLeadsFromCSV(leadsText)
      source = 'csv'
    } else {
      parsedLeads = parseLeadsFromText(leadsText)
      source = 'paste'
    }

    if (parsedLeads.length === 0) {
      return NextResponse.json({ error: 'No valid leads found' }, { status: 400 })
    }

    // Import leads (with deduplication)
    const { imported, deduped } = await importLeads(goalId, user.id, parsedLeads, source)

    // Get latest run for this goal
    const { data: run } = await supabase
      .from('execution_runs')
      .select('id')
      .eq('goal_id', goalId)
      .order('started_at', { ascending: false })
      .limit(1)
      .single()

    if (run) {
      // Emit events
      await emitEvent(run.id, goalId, {
        kind: 'leads_imported',
        message: `Imported ${imported} leads from ${source}`,
        data: { imported, deduped, source, total: parsedLeads.length },
      })

      if (deduped > 0) {
        await emitEvent(run.id, goalId, {
          kind: 'leads_deduped',
          message: `Skipped ${deduped} duplicate leads`,
          data: { deduped },
        })
      }
    }

    return NextResponse.json({
      success: true,
      imported,
      deduped,
      total: parsedLeads.length,
    })
  } catch (error: any) {
    console.error('Error importing leads:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to import leads' },
      { status: 500 }
    )
  }
}
