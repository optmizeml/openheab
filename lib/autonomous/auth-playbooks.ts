/**
 * UNIVERSAL LOGIN ORCHESTRATION — SECTION 1.2: AuthPlaybook JSON
 * Structured playbook for login orchestration: entry points, SSO detection, workspace selection, post-login proof.
 */

import { createClient } from '@/lib/supabase/server'
import type { AuthSurface, AuthSurfaceType, AuthEntryPoint } from './types'

export interface AuthPlaybook {
  entryPoints: Array<{ pathHint: string; labelHints: string[]; rankWeight: number }>
  loginWallSignals: {
    urlPatterns: string[]
    textHints: string[]
    fieldHints: string[]
  }
  ssoProviders: Array<{
    name: string
    buttonHints: string[]
    domainHints: string[]
  }>
  workspaceSelector?: {
    signals: string[]
    selectionStrategies: string[]
  }
  postLoginProof: {
    independenceClassesPreferred: string[]
    signals: string[]
  }
  safeResumeSteps: string[]
}

/**
 * Get or compile AuthPlaybook for authFamilyKey + domainFingerprint.
 */
export async function getAuthPlaybook(
  authFamilyKey: string,
  domainFingerprint: string
): Promise<AuthPlaybook | null> {
  const supabase = await createClient()
  const { data: surface } = await supabase
    .from('auth_surfaces')
    .select('*')
    .eq('auth_family_key', authFamilyKey)
    .eq('domain_fingerprint', domainFingerprint)
    .single()

  if (!surface) return null

  const { data: entryPoints } = await supabase
    .from('auth_entry_points')
    .select('*')
    .eq('auth_surface_id', surface.id)
    .order('success_rate', { ascending: false })
    .limit(10)

  return compilePlaybookFromSurface(surface, entryPoints ?? [])
}

/**
 * Compile playbook from surface + entry points.
 */
function compilePlaybookFromSurface(surface: any, entryPoints: any[]): AuthPlaybook {
  const entryPointsList = entryPoints.map((ep) => ({
    pathHint: ep.path_hint,
    labelHints: ep.label_hints ?? [],
    rankWeight: parseFloat(ep.success_rate ?? 0.5),
  }))

  const loginWallSignals = {
    urlPatterns: ['/login', '/signin', '/auth', '/account/login'],
    textHints: ['Sign in', 'Log in', 'Email', 'Password', 'Continue'],
    fieldHints: ['email', 'username', 'password'],
  }

  const ssoProviders: Array<{ name: string; buttonHints: string[]; domainHints: string[] }> = []
  if (surface.surface_type === 'sso') {
    const family = surface.auth_family_key
    if (family === 'google') {
      ssoProviders.push({
        name: 'google',
        buttonHints: ['Sign in with Google', 'Continue with Google'],
        domainHints: ['accounts.google.com'],
      })
    } else if (family === 'microsoft') {
      ssoProviders.push({
        name: 'microsoft',
        buttonHints: ['Sign in with Microsoft', 'Continue with Microsoft'],
        domainHints: ['login.microsoftonline.com'],
      })
    }
  }

  const workspaceSelector =
    surface.surface_type === 'workspace_selector'
      ? {
          signals: ['Select workspace', 'Choose organization', 'Select account'],
          selectionStrategies: ['by_name', 'by_domain', 'first_match'],
        }
      : undefined

  const postLoginProof = {
    independenceClassesPreferred: ['artifact', 'interface_state'],
    signals: ['Logout', 'Account', 'Settings', 'Dashboard'],
  }

  const safeResumeSteps = ['close_modal', 'skip_tour', 'dismiss_cookie_banner']

  return {
    entryPoints: entryPointsList,
    loginWallSignals,
    ssoProviders,
    workspaceSelector,
    postLoginProof,
    safeResumeSteps,
  }
}

/**
 * Record exploration result: update auth_surfaces + auth_entry_points.
 */
export async function recordExplorationResult(
  authFamilyKey: string,
  domainFingerprint: string,
  result: {
    surfaceType: AuthSurfaceType
    entryPoints: Array<{ pathHint: string; labelHints: string[]; methodHints?: string[] }>
    ssoProviders?: Array<{ name: string; buttonHints: string[] }>
    workspaceSelector?: { signals: string[] }
  }
): Promise<AuthSurface> {
  const supabase = await createClient()
  const { data: existing } = await supabase
    .from('auth_surfaces')
    .select('*')
    .eq('auth_family_key', authFamilyKey)
    .eq('domain_fingerprint', domainFingerprint)
    .single()

  let surface: AuthSurface
  if (existing) {
    const { data: updated } = await supabase
      .from('auth_surfaces')
      .update({
        surface_type: result.surfaceType,
        confidence: Math.min(1, ((existing as any).confidence ?? 0.5) * 0.9 + 0.1),
        last_seen_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
      .select()
      .single()
    surface = mapSurface(updated!)
  } else {
    const { data: created } = await supabase
      .from('auth_surfaces')
      .insert({
        auth_family_key: authFamilyKey,
        domain_fingerprint: domainFingerprint,
        surface_type: result.surfaceType,
        confidence: 0.7,
      })
      .select()
      .single()
    surface = mapSurface(created!)
  }

  for (const ep of result.entryPoints.slice(0, 10)) {
    const { data: existingEp } = await supabase
      .from('auth_entry_points')
      .select('id')
      .eq('auth_surface_id', surface.id)
      .eq('path_hint', ep.pathHint)
      .single()

    if (existingEp) {
      await supabase
        .from('auth_entry_points')
        .update({
          label_hints: ep.labelHints,
          method_hints: ep.methodHints ?? [],
          last_used_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', existingEp.id)
    } else {
      await supabase.from('auth_entry_points').insert({
        auth_surface_id: surface.id,
        path_hint: ep.pathHint,
        label_hints: ep.labelHints,
        method_hints: ep.methodHints ?? [],
        success_rate: 0.5,
      })
    }
  }

  return surface
}

function mapSurface(row: any): AuthSurface {
  return {
    id: row.id,
    authFamilyKey: row.auth_family_key,
    domainFingerprint: row.domain_fingerprint,
    surfaceType: row.surface_type,
    confidence: parseFloat(row.confidence ?? 0.5),
    lastSeenAt: new Date(row.last_seen_at),
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}
