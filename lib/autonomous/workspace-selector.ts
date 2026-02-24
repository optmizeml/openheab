/**
 * UNIVERSAL LOGIN ORCHESTRATION — SECTION 2.3: Workspace / Tenant Selection
 * Detect workspace selector. If cannot auto-select safely -> NEEDS_USER with single prompt.
 */

import { createClient } from '@/lib/supabase/server'
import type { AuthSurface } from './types'

export interface WorkspaceSelectorDetection {
  detected: boolean
  candidateWorkspacesText: string[]
  signals: string[]
}

/**
 * Detect workspace selector on page.
 */
export async function detectWorkspaceSelector(browserOperator: any): Promise<WorkspaceSelectorDetection> {
  try {
    const snapshot = await browserOperator.snapshot()
    const elements = (snapshot as any)?.elements ?? []
    const signals: string[] = []
    const candidateWorkspacesText: string[] = []

    for (const el of elements) {
      const text = (el.text || '').toLowerCase()
      const role = el.role || ''
      const label = el.label || ''

      if (
        text.includes('select workspace') ||
        text.includes('choose organization') ||
        text.includes('select account') ||
        text.includes('workspace') ||
        text.includes('organization')
      ) {
        signals.push(text.slice(0, 100))
      }

      if (role === 'option' || role === 'button' || label.includes('workspace') || label.includes('org')) {
        const candidateText = (el.text || el.label || '').trim()
        if (candidateText.length > 0 && candidateText.length < 100) {
          candidateWorkspacesText.push(candidateText)
        }
      }
    }

    return {
      detected: signals.length > 0 || candidateWorkspacesText.length > 0,
      candidateWorkspacesText: [...new Set(candidateWorkspacesText)].slice(0, 10),
      signals: [...new Set(signals)].slice(0, 10),
    }
  } catch {
    return { detected: false, candidateWorkspacesText: [], signals: [] }
  }
}

/**
 * Save chosen workspace ID as non-sensitive preference for that authSurface.
 */
export async function saveWorkspaceSelection(
  authSurfaceId: string,
  userId: string,
  workspaceId: string,
  workspaceName?: string
): Promise<void> {
  const supabase = await createClient()
  await supabase
    .from('workspace_selections')
    .upsert(
      {
        auth_surface_id: authSurfaceId,
        user_id: userId,
        workspace_id: workspaceId,
        workspace_name: workspaceName,
        selected_at: new Date().toISOString(),
      },
      { onConflict: 'auth_surface_id,user_id' }
    )
}

/**
 * Get saved workspace selection for authSurface + user.
 */
export async function getWorkspaceSelection(
  authSurfaceId: string,
  userId: string
): Promise<{ workspaceId: string; workspaceName?: string } | null> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('workspace_selections')
    .select('workspace_id, workspace_name')
    .eq('auth_surface_id', authSurfaceId)
    .eq('user_id', userId)
    .single()

  return data ? { workspaceId: (data as any).workspace_id, workspaceName: (data as any).workspace_name } : null
}
