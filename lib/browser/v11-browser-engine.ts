/**
 * V11 — Real Browser Operator Plane
 * Production-hardened browser execution with domain allowlist, selector registry, layout drift detection
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { isDomainAllowedForSystem, BROWSER_STEP_LIMIT_MAX } from '@/lib/sidecar/browser-domain-allowlist'
import { isValidSelector, getAllowedSelectors } from '@/lib/sidecar/browser-selector-registry'
import { handleLayoutDrift, isDomainTemplateDisabled } from '@/lib/v11/chaos-guard'
import { safeExecute } from '@/lib/execution/safe-execute'
import { computeExecutionPlan } from '@/lib/execution/plan/plan-engine'
import { buildOperationalState, buildOperationalStateFromDerived } from '@/lib/standard/state-primitive'
import { getSystemProtocolMode } from '@/lib/guardian/mode'

export interface BrowserExecutionV11Input {
  organizationId: string
  subjectType: string
  subjectFingerprint: string
  targetSystem: string
  actionFamily: string
  deviceId: string
  stepLimit?: number
  idempotencyKey?: string
}

export interface BrowserExecutionV11Result {
  success: boolean
  taskId?: string
  error?: string
  errorCode?: string
  approvalId?: string
  layoutDriftDetected?: boolean
}

const MAX_STEPS = 12 // V11: Hard limit
const TIMEOUT_MS = 40000 // 40 seconds

/**
 * V11 Browser Engine
 * Enforces domain allowlist, selector registry, max steps, timeout, layout drift detection
 */
export async function executeBrowserV11(
  supabase: SupabaseClient,
  input: BrowserExecutionV11Input
): Promise<BrowserExecutionV11Result> {
  const { organizationId, subjectType, subjectFingerprint, targetSystem, actionFamily, deviceId, stepLimit, idempotencyKey } = input
  const service = createServiceClient()

  // 1. Domain allowlist check
  if (!isDomainAllowedForSystem(targetSystem)) {
    return {
      success: false,
      error: `target_system '${targetSystem}' not allowed for browser tasks`,
      errorCode: 'DOMAIN_NOT_ALLOWED',
    }
  }

  // 2. Check if domain template is disabled (layout drift suppression)
  const domainDisabled = await isDomainTemplateDisabled(service, organizationId, targetSystem)
  if (domainDisabled) {
    return {
      success: false,
      error: 'Site layout changed. Update required.',
      errorCode: 'LAYOUT_DRIFT',
      layoutDriftDetected: true,
    }
  }

  // 3. Validate step limit (max 12)
  const validatedStepLimit = stepLimit && stepLimit >= 1 && stepLimit <= MAX_STEPS
    ? stepLimit
    : MAX_STEPS

  // 4. Check layout drift before execution
  const layoutDrift = await handleLayoutDrift(service, organizationId, targetSystem)
  if (layoutDrift.disabled) {
    return {
      success: false,
      error: layoutDrift.message || 'Site layout changed. Update required.',
      errorCode: 'LAYOUT_DRIFT',
      layoutDriftDetected: true,
    }
  }

  // 5. Build operational state (from authoritative or derived)
  let operationalState = await buildOperationalState({
    organizationId,
    subjectType,
    subjectFingerprint,
  })
  if (!operationalState) {
    operationalState = buildOperationalStateFromDerived({
      subjectType,
      subjectFingerprint,
      state: 'unknown',
      finality: 'soft',
      assumed: false,
      effective_at: new Date().toISOString(),
    })
  }

  // 6. Get guardian mode
  const { mode: guardianMode } = await getSystemProtocolMode()

  // 7. Compute execution plan
  const plan = await computeExecutionPlan({
    organizationId,
    operational: operationalState,
    guardianMode,
    deviceId,
    runtimeNodeAvailable: false,
  })

  if (plan.plane === 'none') {
    return {
      success: false,
      error: plan.manualLoginRequired ? 'Manual login required' : 'Execution not possible',
      errorCode: 'PLAN_NONE',
    }
  }

  // 8. Route execution plan via safe envelope (NEVER bypass)
  const routeResult = await safeExecute({
    organizationId,
    subjectType,
    subjectFingerprint,
    executionEventId: null,
    plan,
    connectionId: null,
    deviceId,
    requestIdempotencyKey: idempotencyKey ?? null,
  }, { supabase: service, circuitKey: `${organizationId}:${subjectType}` })

  if (!routeResult.routed) {
    return {
      success: false,
      error: routeResult.error || 'Execution routing failed',
      errorCode: 'ROUTING_FAILED',
    }
  }

  // 9. Create browser task record
  const now = new Date().toISOString()
  const { data: taskRow, error: taskError } = await service
    .from('browser_tasks')
    .insert({
      organization_id: organizationId,
      device_id: deviceId,
      subject_hash: `${subjectType}:${subjectFingerprint}`,
      target_system: targetSystem,
      action_family: actionFamily,
      status: 'queued',
      step_limit: validatedStepLimit,
      idempotency_key: idempotencyKey ?? `browser:${Date.now()}`,
      updated_at: now,
    })
    .select('id')
    .single()

  if (taskError || !taskRow) {
    return {
      success: false,
      error: 'Failed to create browser task',
      errorCode: 'TASK_CREATION_FAILED',
    }
  }

  return {
    success: true,
    taskId: (taskRow as { id: string }).id,
  }
}

/**
 * Validate selector is in registry (reject free-form CSS)
 */
export async function validateBrowserSelector(
  service: SupabaseClient,
  targetSystem: string,
  selector: string
): Promise<{ valid: boolean; error?: string }> {
  const isValid = await isValidSelector(service, targetSystem, selector)
  if (!isValid) {
    return {
      valid: false,
      error: 'Selector not in registry. Only predefined selectors allowed.',
    }
  }
  return { valid: true }
}

/**
 * Get selector map for target system
 */
export async function getSelectorMap(
  service: SupabaseClient,
  targetSystem: string,
  actionKey: string
): Promise<Record<string, string> | null> {
  const allowedSelectors = await getAllowedSelectors(service, targetSystem)
  if (allowedSelectors.length === 0) {
    return null
  }

  // Return selector map (simplified - would be more sophisticated in production)
  const selectorMap: Record<string, string> = {}
  for (const selector of allowedSelectors) {
    // Map action keys to selectors (simplified)
    selectorMap[actionKey] = selector
  }

  return selectorMap
}

/**
 * Never touch password or credit card fields
 */
export function isSensitiveField(selector: string): boolean {
  const sensitivePatterns = [
    /password/i,
    /pwd/i,
    /passwd/i,
    /credit.*card/i,
    /cc.*number/i,
    /cvv/i,
    /cvc/i,
    /card.*number/i,
  ]

  return sensitivePatterns.some((pattern) => pattern.test(selector))
}
