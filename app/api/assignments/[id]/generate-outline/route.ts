export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { AcademicAgent } from '@/lib/agents/academic-agent'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: assignment } = await supabase
      .from('assignments')
      .select('*')
      .eq('id', params.id)
      .eq('user_id', user.id)
      .single()

    if (!assignment) {
      return NextResponse.json({ error: 'Assignment not found' }, { status: 404 })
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

    const academicAgent = new AcademicAgent({
      userId: user.id,
      identity: profile,
    })

    // Generate outline
    const outline = await academicAgent.generateOutline(assignment as any)

    return NextResponse.json({ outline })
  } catch (error: any) {
    console.error('Outline generation error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
