import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { PlaybookEngine } from '@/lib/playbooks/engine'

/**
 * Create a new project
 * Zero-config: works immediately without integrations
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { goal, success_definition, constraints } = await request.json()

    if (!goal) {
      return NextResponse.json({ error: 'Goal is required' }, { status: 400 })
    }

    // Match playbook
    const playbookId = await PlaybookEngine.matchPlaybook(goal)
    const playbook = await PlaybookEngine.getPlaybook(playbookId, supabase)

    if (!playbook) {
      return NextResponse.json({ error: 'Failed to match playbook' }, { status: 500 })
    }

    // Create project
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .insert({
        user_id: user.id,
        goal,
        success_definition: success_definition || null,
        constraints: constraints || {},
        state: 'running',
        playbook_id: playbookId,
      })
      .select()
      .single()

    if (projectError) {
      return NextResponse.json({ error: projectError.message }, { status: 500 })
    }

    // Start executing playbook (async)
    // This will create deliverables and execute steps
    executePlaybook(project.id, goal, playbook, supabase).catch(console.error)

    return NextResponse.json({
      project,
      playbook: {
        id: playbook.id,
        name: playbook.name,
      },
    })
  } catch (error: any) {
    console.error('Error creating project:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to create project' },
      { status: 500 }
    )
  }
}

/**
 * Execute playbook asynchronously
 */
async function executePlaybook(
  projectId: string,
  goal: string,
  playbook: any,
  supabase: any
) {
  try {
    // Get user ID from project
    const { data: projectData } = await supabase
      .from('projects')
      .select('user_id')
      .eq('id', projectId)
      .single()

    const userId = projectData?.user_id

    // Execute each step in the playbook
    for (const step of playbook.strategy.steps) {
      const result = await PlaybookEngine.executeStep(
        step,
        projectId,
        goal,
        { userId, goal },
        supabase
      )

      if (result.deliverables) {
        // Create deliverables
        for (const deliverable of result.deliverables) {
          await supabase
            .from('deliverables')
            .insert({
              project_id: projectId,
              title: deliverable.title,
              status: deliverable.status || 'in_progress',
              artifact_type: deliverable.artifact_type,
              artifact_path: deliverable.artifact_path || null,
              artifact_url: deliverable.artifact_url || null,
              explanation: deliverable.explanation || `Completed ${step}`,
              shipped_at: deliverable.status === 'shipped' ? new Date().toISOString() : null,
            })
        }
      }

      // Small delay between steps
      await new Promise(resolve => setTimeout(resolve, 2000))
    }

    // Mark project as completed if all steps done
    await supabase
      .from('projects')
      .update({ state: 'completed', completed_at: new Date().toISOString() })
      .eq('id', projectId)
  } catch (error) {
    console.error('Error executing playbook:', error)
    // Mark as blocked if execution fails
    await supabase
      .from('projects')
      .update({ state: 'blocked' })
      .eq('id', projectId)
  }
}
