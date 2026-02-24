/**
 * V11 — Chaos Hardening
 * Dead-end prevention, layout drift suppression, runtime sandbox enforcement
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import type { CommandPipelineResult, CommandOutcome } from '@/lib/operator/v9-command-pipeline'

const VALID_OUTCOMES: CommandOutcome[] = [
  'executed',
  'approval_required',
  'connect_required',
  'continue_on_device',
  'clarify',
]

/**
 * Dead-End Prevention System
 * Ensures every command pipeline result returns one of the 5 valid outcomes
 */
export function assertValidOutcome(result: CommandPipelineResult | null | undefined): CommandPipelineResult {
  if (!result) {
    return createFallbackResult('approval_required')
  }

  if (!VALID_OUTCOMES.includes(result.outcome)) {
    console.error('[ChaosGuard] Invalid outcome:', result.outcome)
    return createFallbackResult('approval_required')
  }

  // Ensure message is never empty
  if (!result.message || result.message.trim().length === 0) {
    result.message = 'Action needed to continue.'
  }

  return result
}

/**
 * Create fallback result for dead-end prevention
 */
function createFallbackResult(outcome: CommandOutcome): CommandPipelineResult {
  return {
    outcome,
    command_id: 'fallback',
    message: 'Action needed to continue.',
    approval_id: outcome === 'approval_required' ? 'fallback-approval' : undefined,
  }
}

/**
 * Layout Drift Auto-Suppression
 * Disable domain template if layout_changed occurs twice within 10 minutes
 */
export async function handleLayoutDrift(
  supabase: SupabaseClient,
  organizationId: string,
  domain: string
): Promise<{ disabled: boolean; message?: string }> {
  const service = createServiceClient()
  const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString()

  // Count layout_changed events in last 10 minutes
  const { count } = await service
    .from('browser_tasks')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .eq('target_system', domain)
    .eq('status', 'failed')
    .like('explanation->>reason', '%layout_changed%')
    .gte('updated_at', tenMinutesAgo)

  if ((count ?? 0) >= 2) {
    // Disable domain template for 1 hour
    const oneHourFromNow = new Date(Date.now() + 60 * 60 * 1000).toISOString()
    try {
      await service
        .from('domain_template_disabled')
        .upsert(
          {
            organization_id: organizationId,
            domain,
            disabled_until: oneHourFromNow,
          },
          { onConflict: 'organization_id,domain' }
        )
    } catch {
      // Ignore if table doesn't exist
    }

    // Create system feed entry
    try {
      await service
        .from('feed_entries')
        .insert({
          organization_id: organizationId,
          subject_hash: `domain:${domain}`,
          entry_type: 'system_notice',
          content: 'Site layout changed. Update required.',
          created_at: new Date().toISOString(),
        })
    } catch {
      // Ignore if table doesn't exist
    }

    return {
      disabled: true,
      message: 'Site layout changed. Update required.',
    }
  }

  return { disabled: false }
}

/**
 * Check if domain template is disabled
 */
export async function isDomainTemplateDisabled(
  supabase: SupabaseClient,
  organizationId: string,
  domain: string
): Promise<boolean> {
  const service = createServiceClient()

  const { data: disabled } = await service
    .from('domain_template_disabled')
    .select('disabled_until')
    .eq('organization_id', organizationId)
    .eq('domain', domain)
    .gt('disabled_until', new Date().toISOString())
    .maybeSingle()

  return !!disabled
}

/**
 * Runtime Sandbox Enforcement Audit
 * Verify cwd, command enum, no shell metacharacters, no env tokens
 */
export interface RuntimeAuditResult {
  valid: boolean
  violations: string[]
  error?: string
}

export function auditRuntimeExecution(
  command: string,
  args: string[],
  cwd: string,
  allowedCommands: string[]
): RuntimeAuditResult {
  const violations: string[] = []

  // 1. Verify command is in allowed enum
  if (!allowedCommands.includes(command)) {
    violations.push(`Command '${command}' not in allowed enum`)
  }

  // 2. Verify cwd is inside allowed repo root (no parent traversal)
  if (cwd.includes('..') || cwd.startsWith('/') || cwd.includes('~')) {
    violations.push('Invalid working directory: parent traversal or absolute path not allowed')
  }

  // 3. Verify no shell metacharacters
  const shellMetacharacters = /[;&|`$(){}[\]<>'"\\]/
  const fullCommand = [command, ...args].join(' ')
  if (shellMetacharacters.test(fullCommand)) {
    violations.push('Shell metacharacters not allowed')
  }

  // 4. Verify no environment access tokens in command
  const envTokenPatterns = [
    /\$[A-Z_]+/,
    /process\.env\.[A-Z_]+/,
    /%[A-Z_]+%/,
  ]
  for (const pattern of envTokenPatterns) {
    if (pattern.test(fullCommand)) {
      violations.push('Environment variable access not allowed')
      break
    }
  }

  if (violations.length > 0) {
    return {
      valid: false,
      violations,
      error: 'Runtime execution security violation',
    }
  }

  return {
    valid: true,
    violations: [],
  }
}

/**
 * Record security event metric
 */
export async function recordSecurityEvent(
  supabase: SupabaseClient,
  organizationId: string,
  eventType: string,
  details: Record<string, unknown>
): Promise<void> {
  const service = createServiceClient()
  const { createHash } = await import('crypto')

  const orgIdHash = createHash('sha256').update(organizationId).digest('hex').slice(0, 16)

  try {
    await service
      .from('security_events')
      .insert({
        org_id_hash: orgIdHash,
        event_type: eventType,
        details: details,
        created_at: new Date().toISOString(),
      })
  } catch {
    // Ignore if table doesn't exist
  }
}
