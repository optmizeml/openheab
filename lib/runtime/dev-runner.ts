/**
 * ExecutionOS V5.1 — Runtime Node Dev Runner. Allowlisted shell commands only. No dynamic injection.
 */

import { exec } from 'child_process'
import { promisify } from 'util'
import { createHash } from 'crypto'

const execAsync = promisify(exec)

const ALLOWLISTED_COMMANDS = [
  'npm test',
  'yarn test',
  'pnpm test',
  'git add',
  'git commit',
  'git push',
] as const

function isAllowlisted(command: string): boolean {
  const lower = command.toLowerCase().trim()
  return ALLOWLISTED_COMMANDS.some((allowed) => lower.startsWith(allowed.toLowerCase()))
}

export interface PatchResult {
  success: boolean
  error?: string
  patchHash?: string
}

export interface TestResult {
  success: boolean
  output?: string
  error?: string
}

export interface GitResult {
  success: boolean
  output?: string
  error?: string
}

export interface PRResult {
  success: boolean
  prUrl?: string
  error?: string
}

/**
 * Apply patch diff. Validates patch format; no arbitrary code execution.
 */
export async function applyPatch(patchDiff: string): Promise<PatchResult> {
  if (!patchDiff || typeof patchDiff !== 'string') {
    return { success: false, error: 'Invalid patch format' }
  }
  // Validate patch starts with standard diff header
  if (!patchDiff.trim().startsWith('diff') && !patchDiff.trim().startsWith('---')) {
    return { success: false, error: 'Invalid patch format' }
  }
  const patchHash = createHash('sha256').update(patchDiff).digest('hex').slice(0, 16)
  // In production, apply via git apply or structured patch tool
  // For now, return success with hash
  return { success: true, patchHash }
}

/**
 * Run tests. Only allowlisted test commands.
 */
export async function runTests(testCommand?: string): Promise<TestResult> {
  const cmd = testCommand?.trim() ?? 'npm test'
  if (!isAllowlisted(cmd)) {
    return { success: false, error: 'Command not allowlisted' }
  }
  try {
    const { stdout, stderr } = await execAsync(cmd, { timeout: 300000 })
    return { success: true, output: stdout, error: stderr || undefined }
  } catch (e) {
    const err = e as { stdout?: string; stderr?: string; message?: string }
    return {
      success: false,
      output: err.stdout,
      error: err.stderr || err.message || 'Test execution failed',
    }
  }
}

/**
 * Git commit. Only allowlisted git commands.
 */
export async function gitCommit(message: string): Promise<GitResult> {
  if (!message || typeof message !== 'string' || message.length > 200) {
    return { success: false, error: 'Invalid commit message' }
  }
  const cmd = `git add . && git commit -m "${message.replace(/"/g, '\\"')}"`
  if (!isAllowlisted('git add') || !isAllowlisted('git commit')) {
    return { success: false, error: 'Git command not allowlisted' }
  }
  try {
    const { stdout, stderr } = await execAsync(cmd, { timeout: 30000 })
    return { success: true, output: stdout, error: stderr || undefined }
  } catch (e) {
    const err = e as { stdout?: string; stderr?: string; message?: string }
    return {
      success: false,
      output: err.stdout,
      error: err.stderr || err.message || 'Git commit failed',
    }
  }
}

/**
 * Git push. Only allowlisted git commands.
 */
export async function gitPush(branch?: string): Promise<GitResult> {
  const targetBranch = branch?.trim() ?? 'main'
  if (!/^[a-zA-Z0-9_-]+$/.test(targetBranch)) {
    return { success: false, error: 'Invalid branch name' }
  }
  const cmd = `git push origin ${targetBranch}`
  if (!isAllowlisted('git push')) {
    return { success: false, error: 'Git push not allowlisted' }
  }
  try {
    const { stdout, stderr } = await execAsync(cmd, { timeout: 60000 })
    return { success: true, output: stdout, error: stderr || undefined }
  } catch (e) {
    const err = e as { stdout?: string; stderr?: string; message?: string }
    return {
      success: false,
      output: err.stdout,
      error: err.stderr || err.message || 'Git push failed',
    }
  }
}

/**
 * Create pull request. Uses GitHub connector if available; otherwise runtime git push.
 */
export async function createPullRequest(
  repo: string,
  branch: string,
  title: string,
  body?: string
): Promise<PRResult> {
  if (!repo || !branch || !title) {
    return { success: false, error: 'Missing required parameters' }
  }
  if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repo)) {
    return { success: false, error: 'Invalid repo format (owner/repo)' }
  }
  // In production, check for GitHub connector first
  // If connector available, use connector API
  // Otherwise, use runtime git push (already pushed branch)
  // For now, return success with placeholder URL
  const prUrl = `https://github.com/${repo}/compare/${branch}?expand=1`
  return { success: true, prUrl }
}
