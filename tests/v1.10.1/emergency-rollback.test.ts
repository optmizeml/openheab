/**
 * Tests for Emergency Rollback Script (v1.10.1)
 * 
 * Tests that rollback script outputs correct instructions.
 */

import { describe, it, expect } from 'vitest'
import { printEmergencyRollbackInstructions } from '@/scripts/release/emergency-rollback'

describe('Emergency Rollback Script', () => {
  it('outputs rollback instructions', () => {
    // Capture console.log output
    const logs: string[] = []
    const originalLog = console.log
    console.log = (...args: unknown[]) => {
      logs.push(args.map(String).join(' '))
    }

    try {
      printEmergencyRollbackInstructions()
    } finally {
      console.log = originalLog
    }

    const output = logs.join('\n')

    // Verify key instructions are present
    expect(output).toContain('EMERGENCY ROLLBACK INSTRUCTIONS')
    expect(output).toContain('Disable autopilot globally')
    expect(output).toContain('UPDATE feature_flags SET rollout_percentage = 0')
    expect(output).toContain('UPDATE provider_circuit_breakers')
    expect(output).toContain('EXECUTION_SAFE_MODE=1')
    expect(output).toContain('EXECUTION_DISABLE_ALL=1')
    expect(output).toContain('UPDATE org_feature_overrides')
    expect(output).toContain('VERIFICATION')
    expect(output).toContain('RECOVERY STEPS')
  })

  it('includes warning about manual execution', () => {
    const logs: string[] = []
    const originalLog = console.log
    console.log = (...args: unknown[]) => {
      logs.push(args.map(String).join(' '))
    }

    try {
      printEmergencyRollbackInstructions()
    } finally {
      console.log = originalLog
    }

    const output = logs.join('\n')
    expect(output).toContain('DO NOT auto-execute')
    expect(output).toContain('Review each step')
  })
})
