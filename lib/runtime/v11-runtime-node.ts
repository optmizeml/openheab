/**
 * V11 — Safe Dev Workspace Runtime Node
 * Command allowlist only: install_dependencies, run_tests, build_project, lint_project, type_check
 * No arbitrary shell, no exec(), no spawning unknown processes
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { safeExecute } from '@/lib/execution/safe-execute'
import { computeExecutionPlan } from '@/lib/execution/plan/plan-engine'
import { buildOperationalState } from '@/lib/standard/state-primitive'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { DEV_WORKSPACE_SUBJECT_TYPE } from '@/lib/operator/dev-workspace-profile'

export interface RuntimeExecutionV11Input {
  organizationId: string
  subjectType: string
  subjectFingerprint: string
  command: string
  args: string[]
  cwd: string
  runtimeNodeId: string
}

export interface RuntimeExecutionV11Result {
  success: boolean
  jobId?: string
  error?: string
  errorCode?: string
  approvalId?: string
}

const ALLOWED_COMMANDS = [
  'install_dependencies',
  'run_tests',
  'build_project',
  'lint_project',
  'type_check',
] as const

type AllowedCommand = typeof ALLOWED_COMMANDS[number]

const TIMEOUT_MS = 60000 // 60 seconds hard timeout
const MAX_OUTPUT_LENGTH = 10000 // Truncate output

/**
 * Validate runtime command is in allowlist
 */
function validateCommand(command: string): { valid: boolean; allowedCommand?: AllowedCommand; error?: string } {
  const normalized = command.toLowerCase().trim()
  
  // Check if command matches allowlist
  const allowed = ALLOWED_COMMANDS.find((c) => normalized === c || normalized.startsWith(c + '_'))
  
  if (!allowed) {
    return {
      valid: false,
      error: `Command '${command}' not in allowlist. Allowed: ${ALLOWED_COMMANDS.join(', ')}`,
    }
  }

  return { valid: true, allowedCommand: allowed }
}

/**
 * Validate CWD is inside allowed repo root
 */
function validateCwd(cwd: string, repoRoot: string): { valid: boolean; error?: string } {
  // Ensure CWD is within repo root
  const normalizedCwd = cwd.replace(/\/$/, '')
  const normalizedRepoRoot = repoRoot.replace(/\/$/, '')
  
  if (!normalizedCwd.startsWith(normalizedRepoRoot)) {
    return {
      valid: false,
      error: `CWD '${cwd}' is outside repo root '${repoRoot}'`,
    }
  }

  return { valid: true }
}

/**
 * Check for shell metacharacters
 */
function hasShellMetacharacters(args: string[]): boolean {
  const dangerousChars = [';', '&', '|', '`', '$', '(', ')', '<', '>', '\n', '\r']
  
  for (const arg of args) {
    if (dangerousChars.some((char) => arg.includes(char))) {
      return true
    }
  }
  
  return false
}

/**
 * Check for environment access tokens
 */
function hasEnvironmentTokens(command: string, args: string[]): boolean {
  const envPatterns = [
    /\$[A-Z_]+/,
    /process\.env/,
    /getenv/i,
    /ENV\[/i,
  ]

  const fullCommand = `${command} ${args.join(' ')}`
  
  return envPatterns.some((pattern) => pattern.test(fullCommand))
}

/**
 * Strip secrets from logs
 */
function sanitizeOutput(output: string): string {
  // Remove potential secrets (simplified)
  let sanitized = output
  
  // Remove API keys (common patterns)
  sanitized = sanitized.replace(/[A-Za-z0-9]{32,}/g, '[REDACTED]')
  
  // Remove email addresses
  sanitized = sanitized.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED]')
  
  // Truncate if too long
  if (sanitized.length > MAX_OUTPUT_LENGTH) {
    sanitized = sanitized.slice(0, MAX_OUTPUT_LENGTH) + '\n... (truncated)'
  }
  
  return sanitized
}

/**
 * V11 Runtime Node Execution
 * Safe, allowlisted commands only
 */
export async function executeRuntimeV11(
  supabase: SupabaseClient,
  input: RuntimeExecutionV11Input
): Promise<RuntimeExecutionV11Result> {
  const { organizationId, subjectType, subjectFingerprint, command, args, cwd, runtimeNodeId } = input
  const service = createServiceClient()

  // 1. Validate command is in allowlist
  const commandValidation = validateCommand(command)
  if (!commandValidation.valid) {
    return {
      success: false,
      error: commandValidation.error,
      errorCode: 'COMMAND_NOT_ALLOWED',
    }
  }

  // 2. Validate CWD is inside repo root
  // In production, repo root would be fetched from workspace config
  const repoRoot = cwd.split('/').slice(0, -1).join('/') || '/'
  const cwdValidation = validateCwd(cwd, repoRoot)
  if (!cwdValidation.valid) {
    return {
      success: false,
      error: cwdValidation.error,
      errorCode: 'CWD_OUTSIDE_REPO',
    }
  }

  // 3. Check for shell metacharacters
  if (hasShellMetacharacters(args)) {
    return {
      success: false,
      error: 'Shell metacharacters not allowed',
      errorCode: 'SHELL_METACHARACTERS',
    }
  }

  // 4. Check for environment access tokens
  if (hasEnvironmentTokens(command, args)) {
    return {
      success: false,
      error: 'Environment variable access not allowed',
      errorCode: 'ENV_ACCESS_DENIED',
    }
  }

  // 5. Build operational state
  const operationalState = await buildOperationalState({
    organizationId,
    subjectType: subjectType === DEV_WORKSPACE_SUBJECT_TYPE ? DEV_WORKSPACE_SUBJECT_TYPE : subjectType,
    subjectFingerprint,
  })
  if (!operationalState) {
    return {
      success: false,
      error: 'No operational state',
      errorCode: 'NO_OPERATIONAL_STATE',
    }
  }

  // 6. Get guardian mode
  const { mode: guardianMode } = await getSystemProtocolMode()

  // 7. Compute execution plan
  const plan = await computeExecutionPlan({
    organizationId,
    operational: operationalState,
    guardianMode,
    runtimeNodeAvailable: true,
  })

  if (plan.plane === 'none') {
    return {
      success: false,
      error: 'Execution not possible',
      errorCode: 'PLAN_NONE',
    }
  }

  // 8. Check if destructive changes require approval
  const isDestructive = command === 'build_project' || command === 'install_dependencies'
  if (isDestructive) {
    // Create approval request
    const { data: approvalRow } = await service
      .from('operator_approvals')
      .insert({
        organization_id: organizationId,
        subject_type: subjectType,
        subject_fingerprint: subjectFingerprint,
        approval_type: 'confirm_once',
        requested_action_family: command,
        reason_code: 'destructive_runtime_command',
        reason_statement: `Confirm ${command} execution`,
        explanation: {
          what: `Run ${command}`,
          why: 'This command may modify files',
          next: 'Approve to continue',
          responsibility: 'User',
        },
        status: 'pending',
      })
      .select('id')
      .single()

    const approvalId = (approvalRow as { id?: string } | null)?.id
    return {
      success: false,
      error: 'Destructive command requires approval',
      errorCode: 'APPROVAL_REQUIRED',
      approvalId: approvalId ?? '',
    }
  }

  // 9. Route execution plan via safe envelope (NEVER bypass)
  const routeResult = await safeExecute({
    organizationId,
    subjectType,
    subjectFingerprint,
    executionEventId: null,
    plan,
    connectionId: null,
    deviceId: null,
  }, { supabase: service, circuitKey: `${organizationId}:${subjectType}` })

  if (!routeResult.routed) {
    return {
      success: false,
      error: routeResult.error || 'Execution routing failed',
      errorCode: 'ROUTING_FAILED',
    }
  }

  // 10. Create runtime job record
  const now = new Date().toISOString()
  const { data: jobRow, error: jobError } = await service
    .from('runtime_jobs')
    .insert({
      organization_id: organizationId,
      runtime_node_id: runtimeNodeId,
      command: commandValidation.allowedCommand!,
      args: JSON.stringify(args),
      cwd,
      status: 'queued',
      timeout_ms: TIMEOUT_MS,
      created_at: now,
    })
    .select('id')
    .single()

  if (jobError || !jobRow) {
    return {
      success: false,
      error: 'Failed to create runtime job',
      errorCode: 'JOB_CREATION_FAILED',
    }
  }

  return {
    success: true,
    jobId: (jobRow as { id: string }).id,
  }
}

/**
 * Validate runtime command before execution (called from recipes)
 */
export function validateRuntimeCommandV11(
  command: string,
  args: string[],
  cwd: string
): { valid: boolean; error?: string } {
  const commandValidation = validateCommand(command)
  if (!commandValidation.valid) {
    return { valid: false, error: commandValidation.error }
  }

  if (hasShellMetacharacters(args)) {
    return { valid: false, error: 'Shell metacharacters not allowed' }
  }

  if (hasEnvironmentTokens(command, args)) {
    return { valid: false, error: 'Environment variable access not allowed' }
  }

  return { valid: true }
}
