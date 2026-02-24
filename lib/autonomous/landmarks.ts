/**
 * UNIVERSAL LOGIN ORCHESTRATION — SECTION 4.1/4.2: Page Landmark Model
 * Stable landmarks: nav menus, settings gear, billing tabs, subscription section, invoices table, account dropdown.
 */

import { createClient } from '@/lib/supabase/server'
import type { ElementTarget } from './types'
import { createHash } from 'crypto'

export type LandmarkRole =
  | 'nav_menu'
  | 'settings_gear'
  | 'billing_tab'
  | 'subscription_section'
  | 'invoices_table'
  | 'account_dropdown'
  | 'cancel_button'
  | 'confirmation_modal'

export interface Landmark {
  role: LandmarkRole
  text?: string
  surroundingText?: string
  href?: string
  route?: string
  boundingBox?: { x: number; y: number; width: number; height: number }
  fingerprint: string
  confidence: number
}

/**
 * Generate stable fingerprint from role + text + domPath signature.
 */
export function generateLandmarkFingerprint(landmark: {
  role: LandmarkRole
  text?: string
  href?: string
  route?: string
}): string {
  const canonical = `${landmark.role}|${landmark.text || ''}|${landmark.href || landmark.route || ''}`
  return createHash('sha256').update(canonical).digest('hex').slice(0, 16)
}

/**
 * Find landmarks on page. Returns ranked candidates.
 */
export async function findLandmarks(browserOperator: any): Promise<Landmark[]> {
  try {
    const snapshot = await browserOperator.snapshot()
    const elements = (snapshot as any)?.elements ?? []
    const landmarks: Landmark[] = []

    for (const el of elements) {
      const text = el.text || ''
      const role = el.role || ''
      const href = el.href || ''
      const label = el.label || ''
      const textLower = text.toLowerCase()

      let landmarkRole: LandmarkRole | null = null
      if (textLower.includes('settings') || textLower.includes('gear') || label.includes('settings')) {
        landmarkRole = 'settings_gear'
      } else if (textLower.includes('billing') || textLower.includes('invoice') || href.includes('/billing')) {
        landmarkRole = 'billing_tab'
      } else if (textLower.includes('subscription') || textLower.includes('plan')) {
        landmarkRole = 'subscription_section'
      } else if (textLower.includes('invoice') && (role === 'table' || role === 'list')) {
        landmarkRole = 'invoices_table'
      } else if (textLower.includes('account') && (role === 'button' || role === 'menu')) {
        landmarkRole = 'account_dropdown'
      } else if (role === 'navigation' || role === 'nav') {
        landmarkRole = 'nav_menu'
      } else if (textLower.includes('cancel') && textLower.includes('subscription')) {
        landmarkRole = 'cancel_button'
      }

      if (landmarkRole) {
        const fingerprint = generateLandmarkFingerprint({ role: landmarkRole, text, href })
        landmarks.push({
          role: landmarkRole,
          text: text.slice(0, 100),
          surroundingText: label.slice(0, 200),
          href,
          fingerprint,
          confidence: 0.7,
        })
      }
    }

    landmarks.sort((a, b) => b.confidence - a.confidence)
    return landmarks.slice(0, 20)
  } catch {
    return []
  }
}

/**
 * Store landmarks as ElementTargets with independence tags.
 */
export async function storeLandmarksAsTargets(domain: string, landmarks: Landmark[]): Promise<void> {
  const supabase = await createClient()
  for (const lm of landmarks.slice(0, 25)) {
    await supabase.from('element_targets').insert({
      domain,
      visual_label: lm.text,
      surrounding_text: lm.surroundingText,
      role_prediction: lm.role,
      ranking_confidence: lm.confidence,
    })
  }
}
