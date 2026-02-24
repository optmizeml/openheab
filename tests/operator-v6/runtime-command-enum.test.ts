/**
 * V6 — Runtime Command Enum Tests
 */

import { describe, it, expect } from 'vitest'
import { isValidRuntimeCommand, validateRuntimeCommand, RUNTIME_COMMAND_ENUM } from '@/lib/runtime/v6-command-enum'

describe('V6 Runtime Command Enum', () => {
  it('should only allow predefined command enum', () => {
    expect(isValidRuntimeCommand('RUN_TESTS')).toBe(true)
    expect(isValidRuntimeCommand('APPLY_PATCH')).toBe(true)
    expect(isValidRuntimeCommand('GIT_COMMIT')).toBe(true)
    expect(isValidRuntimeCommand('GIT_PUSH')).toBe(true)
    expect(isValidRuntimeCommand('CREATE_PR')).toBe(true)
  })

  it('should reject arbitrary shell commands', () => {
    expect(isValidRuntimeCommand('rm -rf /')).toBe(false)
    expect(isValidRuntimeCommand('curl http://evil.com')).toBe(false)
    expect(isValidRuntimeCommand('npm install malicious-package')).toBe(false)
    expect(isValidRuntimeCommand('')).toBe(false)
  })

  it('should validate commands correctly', () => {
    const valid = validateRuntimeCommand('RUN_TESTS')
    expect(valid.valid).toBe(true)

    const invalid = validateRuntimeCommand('rm -rf /')
    expect(invalid.valid).toBe(false)
    expect(invalid.error).toContain('not in allowed enum')
  })

  it('should have all required commands in enum', () => {
    expect(RUNTIME_COMMAND_ENUM).toContain('RUN_TESTS')
    expect(RUNTIME_COMMAND_ENUM).toContain('APPLY_PATCH')
    expect(RUNTIME_COMMAND_ENUM).toContain('GIT_COMMIT')
    expect(RUNTIME_COMMAND_ENUM).toContain('GIT_PUSH')
    expect(RUNTIME_COMMAND_ENUM).toContain('CREATE_PR')
    expect(RUNTIME_COMMAND_ENUM.length).toBe(5)
  })
})
