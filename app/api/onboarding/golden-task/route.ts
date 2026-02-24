export const dynamic = 'force-dynamic'
/**
 * PHASE 9: Golden First Task API
 * 
 * Handles onboarding flow for new users
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getGoldenFirstTask, executeGoldenFirstTask } from '@/lib/executeos/golden-first-task'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Get golden first task for user
    const task = await getGoldenFirstTask(user.id)

    if (!task) {
      return NextResponse.json({ error: 'No golden task available' }, { status: 404 })
    }

    return NextResponse.json({ task })
  } catch (error: any) {
    console.error('Failed to get golden task:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { simulate = false, task, userInput } = await request.json()

    // Get task if not provided
    const goldenTask = task || await getGoldenFirstTask(user.id)
    
    if (!goldenTask) {
      return NextResponse.json({ error: 'No golden task available' }, { status: 404 })
    }

    // Execute golden first task (or simulate)
    const result = await executeGoldenFirstTask(user.id, goldenTask, userInput)

    if (!result.success) {
      return NextResponse.json({ error: 'Failed to execute task' }, { status: 400 })
    }

    // Receipt is already included in result
    const receipt = result.receipt || 'Task completed! 🎉'

    return NextResponse.json({
      success: true,
      result: result.result,
      proof: result.proof,
      receipt,
      teachingMessage: result.teachingMessage,
      message: 'Golden task completed successfully!',
    })
  } catch (error: any) {
    console.error('Failed to execute golden task:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}
