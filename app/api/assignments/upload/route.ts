export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { AcademicAgent } from '@/lib/agents/academic-agent'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { title, courseName, description, deadline } = body

    if (!title || !deadline) {
      return NextResponse.json({ error: 'Title and deadline required' }, { status: 400 })
    }

    // Get identity profile
    const { data: profile } = await supabase
      .from('identity_profiles')
      .select('*')
      .eq('user_id', user.id)
      .single()

    if (!profile) {
      return NextResponse.json({ error: 'Identity profile not found' }, { status: 400 })
    }

    // Create assignment
    const { data: assignment } = await supabase
      .from('assignments')
      .insert({
        user_id: user.id,
        title,
        course_name: courseName || null,
        description: description || null,
        deadline,
        status: 'pending',
      })
      .select()
      .single()

    if (!assignment) {
      return NextResponse.json({ error: 'Failed to create assignment' }, { status: 500 })
    }

    const academicAgent = new AcademicAgent({
      userId: user.id,
      identity: profile,
    })

    // Extract rubric
    const rubric = await academicAgent.extractRubric(description || '')
    
    // Generate execution plan
    const executionPlan = await academicAgent.generateExecutionPlan(assignment as any)

    // Update assignment
    await supabase
      .from('assignments')
      .update({ rubric, execution_plan: executionPlan })
      .eq('id', assignment.id)

    return NextResponse.json({ assignment, rubric, executionPlan })
  } catch (error: any) {
    console.error('Assignment upload error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
