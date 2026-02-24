/**
 * V9 — Runtime Recipes for Dev Workspace
 * Safe bounded operations that break big tasks into safe steps
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { RUNTIME_COMMANDS } from './v8-fortress'
import { createApprovalRequest } from '@/lib/operator/approvals'
import { computeSubjectHash } from '@/lib/coordination/subject-hash'
import { auditRuntimeExecution, recordSecurityEvent } from '@/lib/v11/chaos-guard'

export type RuntimeRecipe =
  | 'run_tests'
  | 'install_deps'
  | 'format_lint'
  | 'open_pr_draft'

export interface RecipeStep {
  command: typeof RUNTIME_COMMANDS[number]
  args: string[]
  requires_confirm_once?: boolean
  description: string
}

/**
 * Runtime recipes (safe, bounded operations)
 */
const RUNTIME_RECIPES: Record<RuntimeRecipe, RecipeStep[]> = {
  run_tests: [
    {
      command: 'npm_test',
      args: [],
      description: 'Run test suite',
    },
  ],
  install_deps: [
    {
      command: 'npm_test', // Using npm_test as placeholder - would need npm_install command
      args: ['install'],
      description: 'Install dependencies',
    },
  ],
  format_lint: [
    {
      command: 'npm_test',
      args: ['run', 'lint'],
      description: 'Format and lint code',
    },
  ],
  open_pr_draft: [
    {
      command: 'git_add_commit',
      args: [],
      requires_confirm_once: true, // Code changes require confirmation
      description: 'Stage and commit changes',
    },
    {
      command: 'git_push',
      args: [],
      requires_confirm_once: true,
      description: 'Push to remote',
    },
    // Note: PR creation would require GitHub connector
    // This recipe assumes GitHub connector is connected
  ],
}

/**
 * Get recipe steps for a recipe
 */
export function getRecipeSteps(recipe: RuntimeRecipe): RecipeStep[] {
  return RUNTIME_RECIPES[recipe] || []
}

/**
 * Validate and audit runtime command before execution (V11)
 */
export async function validateRuntimeCommand(
  supabase: SupabaseClient,
  organizationId: string,
  command: string,
  args: string[],
  cwd: string
): Promise<{ valid: boolean; error?: string }> {
  // V11: Runtime sandbox enforcement audit
  const audit = auditRuntimeExecution(command, args, cwd, RUNTIME_COMMANDS)
  
  if (!audit.valid) {
    // Record security event
    await recordSecurityEvent(supabase, organizationId, 'runtime_audit_violation', {
      command,
      args,
      cwd,
      violations: audit.violations,
    })
    
    return {
      valid: false,
      error: audit.error || 'Runtime execution security violation',
    }
  }
  
  return { valid: true }
}

/**
 * Check if recipe requires runtime install approval
 */
export async function checkRuntimeInstallRequired(
  supabase: SupabaseClient,
  organizationId: string
): Promise<{ required: boolean; approvalId?: string }> {
  const service = createServiceClient()
  
  const { data: runtimeDevice } = await service
    .from('sidecar_device_registrations')
    .select('device_id')
    .eq('organization_id', organizationId)
    .eq('device_type', 'runtime_node')
    .is('revoked_at', null)
    .limit(1)
    .maybeSingle()
  
  if (runtimeDevice) {
    return { required: false }
  }
  
  // Create install_runtime_node approval
  const { id: approvalId } = await createApprovalRequest(service, {
    organization_id: organizationId,
    subject_type: 'runtime',
    subject_fingerprint: 'install',
    subject_hash: computeSubjectHash('runtime', 'install'),
    approval_type: 'install_runtime_node',
    requested_action_family: 'install',
    reason_code: 'runtime_not_installed',
    reason_statement: 'Install runtime node to continue.',
    explanation: {
      what: 'This needs runtime access.',
      why: 'Dev workspace tasks require runtime node.',
      next: 'Install runtime node.',
      responsibility: 'User',
    },
  })
  
  return { required: true, approvalId }
}

/**
 * Generate clean output summary (no logs dump)
 */
export function generateOutputSummary(
  recipe: RuntimeRecipe,
  steps: Array<{ command: string; exitCode: number; output: string }>
): string {
  const successful = steps.filter((s) => s.exitCode === 0).length
  const total = steps.length
  
  if (successful === total) {
    return `${recipe} completed successfully.`
  }
  
  const failed = steps.filter((s) => s.exitCode !== 0)
  return `${recipe} completed with ${failed.length} error(s). Check logs for details.`
}
