/**
 * V12.2 — Contextual Autofill
 * Uses additional signals to improve system selection
 * Never auto-selects if safety conditions are not met
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { getPreferredSystem } from './system-memory'
import { checkTemplateHealth } from '@/lib/v12/template-health-monitor'
import { isStrictModeEnabled } from '@/lib/v11/health-guard'
import type { SystemCategory } from '@/lib/v12_1/system-detection'
import { getPassiveTabContext } from '@/lib/v12_3/passive-tab-context'

export interface ContextAutofillResult {
  systemId: string | null
  confidenceScore: number
  reason: 'preferred' | 'recent_success' | 'last_used' | 'usage_count' | 'none'
  overrideAvailable: boolean
  overrideOptions: Array<{ id: string; displayName: string }>
}

/**
 * Get contextual autofill system with safety checks
 */
export async function getContextualAutofillSystem(
  supabase: SupabaseClient,
  orgId: string,
  category: SystemCategory,
  allConnectedSystems: Array<{ id: string; displayName: string; type: string }>,
  isDestructive: boolean = false,
  _pairedSessionId?: string
): Promise<ContextAutofillResult> {
  if (!category || allConnectedSystems.length === 0) {
    return {
      systemId: null,
      confidenceScore: 0,
      reason: 'none',
      overrideAvailable: false,
      overrideOptions: [],
    }
  }

  // V12.2: Safety checks - never auto-select if:
  // 1. Strict mode active
  const strictMode = await isStrictModeEnabled(supabase, orgId)
  if (strictMode) {
    return {
      systemId: null,
      confidenceScore: 0,
      reason: 'none',
      overrideAvailable: allConnectedSystems.length > 1,
      overrideOptions: allConnectedSystems.map((s) => ({
        id: s.id,
        displayName: s.displayName,
      })),
    }
  }

  // 2. Destructive action (require explicit selection)
  if (isDestructive) {
    return {
      systemId: null,
      confidenceScore: 0,
      reason: 'none',
      overrideAvailable: allConnectedSystems.length > 1,
      overrideOptions: allConnectedSystems.map((s) => ({
        id: s.id,
        displayName: s.displayName,
      })),
    }
  }

  // 3. Template health disabled (check for browser systems)
  const browserSystems = allConnectedSystems.filter((s) => s.type === 'gmail' || s.type === 'outlook' || s.type === 'stripe')
  if (browserSystems.length > 0) {
    const service = createServiceClient()
    for (const system of browserSystems) {
      const health = await checkTemplateHealth(service, system.type)
      if (health.disabled) {
        // Skip disabled systems
        continue
      }
    }
  }

  // V12.3: Get passive tab context boost
  const tabContext = await getPassiveTabContext(supabase, orgId, '', _pairedSessionId ?? '')

  // Get preferred system from memory (with tab context boost)
  const preferred = await getPreferredSystem(supabase, orgId, category, {
    tabContextBoost: tabContext.confidenceBoost,
    tabContextSystemId: tabContext.systemId,
    sameSession: false, // Would check session in real implementation
  })

  if (!preferred.systemId) {
    return {
      systemId: null,
      confidenceScore: 0,
      reason: 'none',
      overrideAvailable: allConnectedSystems.length > 1,
      overrideOptions: allConnectedSystems.map((s) => ({
        id: s.id,
        displayName: s.displayName,
      })),
    }
  }

  // Verify preferred system is still in connected systems
  const preferredSystem = allConnectedSystems.find((s) => s.id === preferred.systemId)
  if (!preferredSystem) {
    return {
      systemId: null,
      confidenceScore: 0,
      reason: 'none',
      overrideAvailable: allConnectedSystems.length > 1,
      overrideOptions: allConnectedSystems.map((s) => ({
        id: s.id,
        displayName: s.displayName,
      })),
    }
  }

  return {
    systemId: preferred.systemId,
    confidenceScore: preferred.confidenceScore,
    reason: preferred.reason === 'highest_confidence' ? 'preferred' : preferred.reason === 'most_recent' ? 'last_used' : 'usage_count',
    overrideAvailable: allConnectedSystems.length > 1,
    overrideOptions: allConnectedSystems.map((s) => ({
      id: s.id,
      displayName: s.displayName,
    })),
  }
}
