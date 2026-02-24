/**
 * UNIVERSAL LOGIN ORCHESTRATION — SECTION 1.3: Generate AuthPlaybook from exploration
 * Safe, read-only exploration. Never submits credentials.
 */

import { createClient } from '@/lib/supabase/server'
import { normalizeDomainToAuthFamily } from './access-engine'
import { recordExplorationResult } from './auth-playbooks'
import type { AuthSurfaceType } from './types'

const CANDIDATE_PATHS = ['/', '/login', '/signin', '/account', '/billing', '/settings']

function hashDomainFingerprint(domain: string): string {
  const normalized = domain.toLowerCase().replace(/^www\./, '').trim()
  if (normalized.length === 0) return ''
  let h = 0
  for (let i = 0; i < normalized.length; i++) {
    h = (h << 5) - h + normalized.charCodeAt(i)
    h |= 0
  }
  return Math.abs(h).toString(36)
}

/**
 * Explore login entry points: try 3–5 candidate paths, detect login wall, infer surface type.
 */
export async function exploreLoginEntryPoints(
  domain: string
): Promise<{
  surfaceType: AuthSurfaceType
  entryPoints: Array<{ pathHint: string; labelHints: string[]; methodHints?: string[] }>
  ssoProviders?: Array<{ name: string; buttonHints: string[] }>
  workspaceSelector?: { signals: string[] }
}> {
  const authFamilyKey = normalizeDomainToAuthFamily(domain)
  const domainFingerprint = hashDomainFingerprint(domain)

  try {
    const { browserOperator } = await import('@/lib/executeos/browser-operator')
    const entryPoints: Array<{ pathHint: string; labelHints: string[]; methodHints?: string[] }> = []
    let surfaceType: AuthSurfaceType = 'direct_login'
    const ssoProviders: Array<{ name: string; buttonHints: string[] }> = []
    let workspaceSelector: { signals: string[] } | undefined

    for (const path of CANDIDATE_PATHS.slice(0, 5)) {
      const url = `https://${domain}${path}`
      try {
        await browserOperator.navigate(url, { waitFor: 'networkidle', timeout: 8000 })
        await new Promise((resolve) => setTimeout(resolve, 1000))

        const loginWall = await findLoginWall(browserOperator)
        if (loginWall) {
          entryPoints.push({
            pathHint: path,
            labelHints: loginWall.labelHints,
            methodHints: loginWall.methodHints,
          })

          if (loginWall.ssoButtons.length > 0) {
            surfaceType = 'sso'
            for (const btn of loginWall.ssoButtons) {
              if (!ssoProviders.find((p) => p.name === btn.provider)) {
                ssoProviders.push({ name: btn.provider, buttonHints: [btn.text] })
              }
            }
          }

          if (loginWall.workspaceSignals.length > 0) {
            surfaceType = 'workspace_selector'
            workspaceSelector = { signals: loginWall.workspaceSignals }
          }

          if (loginWall.magicLinkHints.length > 0) {
            surfaceType = 'magic_link'
          }
        }
      } catch {
        continue
      }
    }

    if (entryPoints.length > 0) {
      await recordExplorationResult(authFamilyKey, domainFingerprint, {
        surfaceType,
        entryPoints,
        ssoProviders: ssoProviders.length > 0 ? ssoProviders : undefined,
        workspaceSelector,
      })
    }

    return { surfaceType, entryPoints, ssoProviders: ssoProviders.length > 0 ? ssoProviders : undefined, workspaceSelector }
  } catch (e) {
    console.warn(`Exploration failed for ${domain}:`, e)
    return { surfaceType: 'direct_login', entryPoints: [] }
  }
}

async function findLoginWall(browserOperator: any): Promise<{
  labelHints: string[]
  methodHints: string[]
  ssoButtons: Array<{ provider: string; text: string }>
  workspaceSignals: string[]
  magicLinkHints: string[]
} | null> {
  try {
    const snapshot = await browserOperator.snapshot()
    const elements = (snapshot as any)?.elements ?? []
    const labelHints: string[] = []
    const methodHints: string[] = []
    const ssoButtons: Array<{ provider: string; text: string }> = []
    const workspaceSignals: string[] = []
    const magicLinkHints: string[] = []

    for (const el of elements) {
      const text = (el.text || '').toLowerCase()
      const role = el.role || ''
      const label = el.label || ''

      if (text.includes('sign in') || text.includes('log in') || text.includes('email') || text.includes('password')) {
        labelHints.push(text.slice(0, 50))
      }
      if (role === 'textbox' && (label.includes('email') || label.includes('username'))) {
        methodHints.push('email')
      }
      if (text.includes('google') || text.includes('microsoft') || text.includes('sso')) {
        const provider = text.includes('google') ? 'google' : text.includes('microsoft') ? 'microsoft' : 'unknown'
        ssoButtons.push({ provider, text: text.slice(0, 50) })
      }
      if (text.includes('workspace') || text.includes('organization') || text.includes('select account')) {
        workspaceSignals.push(text.slice(0, 50))
      }
      if (text.includes('magic link') || text.includes('email link') || text.includes('check your email')) {
        magicLinkHints.push(text.slice(0, 50))
      }
    }

    if (labelHints.length === 0 && methodHints.length === 0) return null

    return { labelHints, methodHints, ssoButtons, workspaceSignals, magicLinkHints }
  } catch {
    return null
  }
}
