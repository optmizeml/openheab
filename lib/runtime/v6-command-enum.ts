/**
 * V6 — Runtime Command Enum
 * Only predefined commands allowed (no arbitrary shell execution)
 */

export type RuntimeCommandType = 'RUN_TESTS' | 'APPLY_PATCH' | 'GIT_COMMIT' | 'GIT_PUSH' | 'CREATE_PR'

export const RUNTIME_COMMAND_ENUM: RuntimeCommandType[] = [
  'RUN_TESTS',
  'APPLY_PATCH',
  'GIT_COMMIT',
  'GIT_PUSH',
  'CREATE_PR',
]

/**
 * Validate command type is in enum
 */
export function isValidRuntimeCommand(command: string): command is RuntimeCommandType {
  return RUNTIME_COMMAND_ENUM.includes(command as RuntimeCommandType)
}

/**
 * Reject any command not in enum
 */
export function validateRuntimeCommand(command: string): { valid: boolean; error?: string } {
  if (!isValidRuntimeCommand(command)) {
    return {
      valid: false,
      error: `Command "${command}" not in allowed enum. Allowed: ${RUNTIME_COMMAND_ENUM.join(', ')}`,
    }
  }
  return { valid: true }
}
