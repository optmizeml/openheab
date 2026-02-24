/**
 * V8 — Runtime Node Fortress
 * Only allow predefined commands, no arbitrary shell
 */

export type RuntimeCommandEnum =
  | 'npm_test'
  | 'git_status'
  | 'git_add_commit'
  | 'git_push'
  | 'patch_apply'

export const RUNTIME_COMMANDS: RuntimeCommandEnum[] = [
  'npm_test',
  'git_status',
  'git_add_commit',
  'git_push',
  'patch_apply',
]

export const RUNTIME_TIMEOUT_MS = 60000 // 60s hard kill
export const RUNTIME_MAX_OUTPUT_BYTES = 200 * 1024 // 200kb

/**
 * Validate command is in enum
 */
export function isValidRuntimeCommand(command: string): command is RuntimeCommandEnum {
  return RUNTIME_COMMANDS.includes(command as RuntimeCommandEnum)
}

/**
 * Sanitize output (strip secrets, truncate)
 */
export function sanitizeRuntimeOutput(output: string): {
  sanitized: string
  truncated: boolean
  hash: string
} {
  const crypto = require('crypto')
  
  // Strip common secret patterns
  let sanitized = output
    .replace(/password\s*[:=]\s*[^\s]+/gi, 'password: [REDACTED]')
    .replace(/api[_-]?key\s*[:=]\s*[^\s]+/gi, 'api_key: [REDACTED]')
    .replace(/token\s*[:=]\s*[^\s]+/gi, 'token: [REDACTED]')
    .replace(/secret\s*[:=]\s*[^\s]+/gi, 'secret: [REDACTED]')
  
  // Truncate if too long
  let truncated = false
  if (Buffer.byteLength(sanitized, 'utf8') > RUNTIME_MAX_OUTPUT_BYTES) {
    sanitized = sanitized.substring(0, RUNTIME_MAX_OUTPUT_BYTES)
    truncated = true
  }
  
  // Generate hash
  const hash = crypto.createHash('sha256').update(output).digest('hex').substring(0, 16)
  
  return { sanitized, truncated, hash }
}

/**
 * Validate repo root sandbox (no parent directory traversal)
 */
export function validateRepoSandbox(path: string): { valid: boolean; error?: string } {
  if (path.includes('..')) {
    return { valid: false, error: 'Parent directory traversal not allowed' }
  }
  
  if (path.startsWith('/')) {
    return { valid: false, error: 'Absolute paths not allowed' }
  }
  
  return { valid: true }
}
