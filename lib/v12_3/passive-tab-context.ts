/**
 * V12.3 — Passive Tab Context Engine
 * Silently routes commands based on active browser domain
 * Never stores URLs, cookies, or session tokens
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { checkTemplateHealth } from '@/lib/v12/template-health-monitor'
import { isStrictModeEnabled } from '@/lib/v11/health-guard'
import type { SystemCategory } from '@/lib/v12_1/system-detection'

export interface TabContextResult {
  domain: string | null
  confidenceBoost: number
  systemId: string | null
  reason: 'active_tab' | 'last_browser_task' | 'none'
}

const DOMAIN_EXPIRY_MS = 5 * 60 * 1000 // 5 minutes
const CONFIDENCE_BOOST_ACTIVE_TAB = 0.15
const CONFIDENCE_BOOST_LAST_TASK = 0.10

// Domain to system category mapping
const DOMAIN_CATEGORY_MAP: Record<string, SystemCategory> = {
  'mail.google.com': 'email_system',
  'outlook.live.com': 'email_system',
  'outlook.office.com': 'email_system',
  'dashboard.stripe.com': 'billing_system',
  'stripe.com': 'billing_system',
  'github.com': 'dev_workspace',
  'vercel.com': 'deploy_system',
  'zendesk.com': 'support_system',
}

// Domain to system type mapping
const DOMAIN_SYSTEM_MAP: Record<string, string> = {
  'mail.google.com': 'gmail',
  'outlook.live.com': 'outlook',
  'outlook.office.com': 'outlook',
  'dashboard.stripe.com': 'stripe',
  'stripe.com': 'stripe',
  'github.com': 'github',
  'vercel.com': 'vercel',
  'zendesk.com': 'zendesk',
}

const MAX_DOMAIN_LENGTH = 255
const ALLOWLIST_DOMAINS = new Set(Object.keys(DOMAIN_CATEGORY_MAP))

/**
 * Extract domain from URL (never store full URL). V12.3: domain only, no path/query.
 */
function extractDomain(url: string): string | null {
  try {
    const cleanUrl = url.replace(/^https?:\/\//, '').split('/')[0].split('?')[0]
    const domain = cleanUrl.toLowerCase().trim()
    if (domain.length > MAX_DOMAIN_LENGTH) return null
    return domain
  } catch {
    return null
  }
}

/**
 * V12.3: Validate domain context — allowlist only, max 255, no path/query.
 * If invalid: ignore silently, do not crash, do not store.
 */
export function validateDomainContext(domain: string | null): domain is string {
  if (!domain || typeof domain !== 'string') return false
  const d = domain.trim().toLowerCase()
  if (d.length === 0 || d.length > MAX_DOMAIN_LENGTH) return false
  if (!ALLOWLIST_DOMAINS.has(d)) return false
  // No path, no query
  if (d.includes('/') || d.includes('?')) return false
  return true
}

/**
 * Get passive tab context for routing boost
 */
export async function getPassiveTabContext(
  supabase: SupabaseClient,
  orgId: string,
  commandText: string,
  pairedSessionId?: string
): Promise<TabContextResult> {
  const service = createServiceClient()

  // V12.3: Safety checks - never use tab context if:
  // 1. Strict mode active
  const strictMode = await isStrictModeEnabled(service, orgId)
  if (strictMode) {
    return {
      domain: null,
      confidenceBoost: 0,
      systemId: null,
      reason: 'none',
    }
  }

  // 2. Get active tab domain from paired device (if available)
  let activeDomain: string | null = null
  if (pairedSessionId) {
    // In real implementation, would query paired device for active tab
    // For now, stub: would get from sidecar_device_registrations or browser context
    // Never store full URL, only domain
  }

  // 3. Get last active browser task domain
  const { data: lastBrowserTask } = await service
    .from('browser_tasks')
    .select('domain, created_at, connection_id')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  const lastDomain = (lastBrowserTask as { domain?: string; created_at?: string } | null)?.domain
  const lastTaskTime = lastBrowserTask
    ? new Date((lastBrowserTask as { created_at: string }).created_at).getTime()
    : 0
  const isRecent = Date.now() - lastTaskTime < DOMAIN_EXPIRY_MS

  // 4. Determine which domain to use
  let selectedDomain: string | null = null
  let confidenceBoost = 0
  let reason: 'active_tab' | 'last_browser_task' | 'none' = 'none'
  let systemId: string | null = null

  if (activeDomain && DOMAIN_CATEGORY_MAP[activeDomain]) {
    // Active tab takes priority
    selectedDomain = activeDomain
    confidenceBoost = CONFIDENCE_BOOST_ACTIVE_TAB
    reason = 'active_tab'
    
    // Get system ID from connection
    const systemType = DOMAIN_SYSTEM_MAP[activeDomain]
    if (systemType) {
      const { data: connection } = await service
        .from('org_connections')
        .select('id')
        .eq('organization_id', orgId)
        .eq('provider', systemType)
        .eq('status', 'active')
        .limit(1)
        .maybeSingle()
      
      systemId = (connection as { id?: string } | null)?.id ?? null
    }
  } else if (lastDomain && isRecent && DOMAIN_CATEGORY_MAP[lastDomain]) {
    // Last browser task as fallback
    selectedDomain = lastDomain
    confidenceBoost = CONFIDENCE_BOOST_LAST_TASK
    reason = 'last_browser_task'
    
    // Get system ID from connection
    const systemType = DOMAIN_SYSTEM_MAP[lastDomain]
    if (systemType) {
      const { data: connection } = await service
        .from('org_connections')
        .select('id')
        .eq('organization_id', orgId)
        .eq('provider', systemType)
        .eq('status', 'active')
        .limit(1)
        .maybeSingle()
      
      systemId = (connection as { id?: string } | null)?.id ?? null
    }
  }

  // 5. Verify template health (if browser system)
  if (selectedDomain && systemId) {
    const systemType = DOMAIN_SYSTEM_MAP[selectedDomain]
    if (systemType) {
      const health = await checkTemplateHealth(service, systemType)
      if (health.disabled) {
        return {
          domain: null,
          confidenceBoost: 0,
          systemId: null,
          reason: 'none',
        }
      }
    }
  }

  // V12.3: Only return if domain passes validation (allowlist, max 255, no path/query)
  if (selectedDomain && !validateDomainContext(selectedDomain)) {
    return {
      domain: null,
      confidenceBoost: 0,
      systemId: null,
      reason: 'none',
    }
  }

  return {
    domain: selectedDomain,
    confidenceBoost,
    systemId,
    reason,
  }
}

/**
 * Store domain context (minimal, expires after 5 minutes)
 */
export async function storeDomainContext(
  supabase: SupabaseClient,
  orgId: string,
  domain: string
): Promise<void> {
  const d = extractDomain(domain)
  if (!d || !validateDomainContext(d)) return // V12.3: invalid — ignore silently, do not store
  const service = createServiceClient()
  const now = new Date().toISOString()
  try {
    await service
      .from('domain_context_cache')
      .upsert(
        {
          org_id: orgId,
          domain: d,
          timestamp: now,
          expires_at: new Date(Date.now() + DOMAIN_EXPIRY_MS).toISOString(),
        },
        { onConflict: 'org_id,domain' }
      )
  } catch {
    // Best-effort; ignore
  }
}
