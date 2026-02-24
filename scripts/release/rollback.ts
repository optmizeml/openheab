#!/usr/bin/env tsx
/**
 * Rollback Script — Prints deterministic rollback instructions
 * 
 * DOES NOT auto-edit production.
 * Only outputs exact steps to rollback safely.
 */

import { readFileSync, existsSync } from 'fs'
import { join } from 'path'

const RUNBOOKS_PATH = join(process.cwd(), 'docs/RUNBOOKS.md')

interface RollbackStep {
  step: number
  title: string
  command: string
  description: string
  reversible: boolean
}

function generateRollbackSteps(): RollbackStep[] {
  return [
    {
      step: 1,
      title: 'Set global kill switch',
      command: 'export EXECUTION_DISABLE_ALL=1',
      description: 'Disables execution system-wide. Blocks all execution immediately.',
      reversible: true,
    },
    {
      step: 2,
      title: 'Set org kill switch',
      command: `UPDATE org_execution_overrides 
SET execution_disabled = true, 
    reason_code = 'ROLLBACK',
    updated_at = NOW()
WHERE organization_id = '<org-id>';`,
      description: 'Disables execution for specific organization.',
      reversible: true,
    },
    {
      step: 3,
      title: 'Disable autopilot policies',
      command: `UPDATE autopilot_policies 
SET enabled = false, 
    updated_at = NOW()
WHERE org_id = '<org-id>';`,
      description: 'Stops autopilot from enqueueing new executions.',
      reversible: true,
    },
    {
      step: 4,
      title: 'Disable destructive scopes',
      command: `UPDATE execution_scopes_devices 
SET enabled = false 
WHERE organization_id = '<org-id>' 
AND allowed_action_key IN ('payment', 'delete', 'irreversible_action');

UPDATE execution_scopes_connections 
SET enabled = false 
WHERE connection_id IN (
  SELECT id FROM org_connections WHERE organization_id = '<org-id>'
)
AND allowed_action_key IN ('payment', 'delete', 'irreversible_action');`,
      description: 'Prevents execution of destructive actions.',
      reversible: true,
    },
    {
      step: 5,
      title: 'Force close circuit breakers (if provider issues)',
      command: `UPDATE provider_circuit_breakers 
SET state = 'closed', 
    failure_count_5m = 0,
    opened_at = NULL,
    next_retry_at = NULL
WHERE organization_id = '<org-id>' 
AND provider = '<provider>';`,
      description: 'Closes circuit breaker to allow retry (use only if provider is confirmed healthy).',
      reversible: false,
    },
  ]
}

function generateRecoverySteps(): RollbackStep[] {
  return [
    {
      step: 1,
      title: 'Remove global kill switch',
      command: 'unset EXECUTION_DISABLE_ALL',
      description: 'Re-enables execution system-wide.',
      reversible: false,
    },
    {
      step: 2,
      title: 'Remove org kill switch',
      command: `UPDATE org_execution_overrides 
SET execution_disabled = false,
    reason_code = NULL,
    updated_at = NOW()
WHERE organization_id = '<org-id>';`,
      description: 'Re-enables execution for organization.',
      reversible: false,
    },
    {
      step: 3,
      title: 'Re-enable autopilot',
      command: `UPDATE autopilot_policies 
SET enabled = true,
    updated_at = NOW()
WHERE org_id = '<org-id>';`,
      description: 'Re-enables autopilot execution.',
      reversible: false,
    },
    {
      step: 4,
      title: 'Re-enable scopes',
      command: `UPDATE execution_scopes_devices 
SET enabled = true 
WHERE organization_id = '<org-id>';

UPDATE execution_scopes_connections 
SET enabled = true 
WHERE connection_id IN (
  SELECT id FROM org_connections WHERE organization_id = '<org-id>'
);`,
      description: 'Re-enables scope bindings.',
      reversible: false,
    },
  ]
}

function printRollbackInstructions() {
  console.log('='.repeat(80))
  console.log('ROLLBACK INSTRUCTIONS')
  console.log('='.repeat(80))
  console.log('')
  console.log('⚠️  WARNING: These commands DO NOT auto-execute.')
  console.log('⚠️  Review each step before executing in production.')
  console.log('')
  console.log('Replace <org-id> and <provider> with actual values.')
  console.log('')

  const steps = generateRollbackSteps()
  console.log('ROLLBACK STEPS:')
  console.log('')
  steps.forEach((s) => {
    console.log(`${s.step}. ${s.title}`)
    console.log(`   ${s.description}`)
    console.log(`   Reversible: ${s.reversible ? 'Yes' : 'No'}`)
    console.log('')
    console.log('   Command:')
    console.log(`   ${s.command.split('\n').join('\n   ')}`)
    console.log('')
  })

  console.log('='.repeat(80))
  console.log('RECOVERY STEPS (after rollback)')
  console.log('='.repeat(80))
  console.log('')

  const recoverySteps = generateRecoverySteps()
  recoverySteps.forEach((s) => {
    console.log(`${s.step}. ${s.title}`)
    console.log(`   ${s.description}`)
    console.log('')
    console.log('   Command:')
    console.log(`   ${s.command.split('\n').join('\n   ')}`)
    console.log('')
  })

  console.log('='.repeat(80))
  console.log('VERIFICATION')
  console.log('='.repeat(80))
  console.log('')
  console.log('After rollback, verify execution is blocked:')
  console.log('')
  console.log('  curl -H "Authorization: Bearer <secret>" \\')
  console.log('    "https://app.executeos.com/api/org/<org-id>/execution/diagnose?subject_type=test&subject_fingerprint=test"')
  console.log('')
  console.log('After recovery, verify execution resumes:')
  console.log('')
  console.log('  - Check execution feed for new events')
  console.log('  - Monitor circuit breakers')
  console.log('  - Check diagnosis endpoint')
  console.log('')

  if (existsSync(RUNBOOKS_PATH)) {
    console.log('For detailed runbooks, see: docs/RUNBOOKS.md')
  }
}

if (require.main === module) {
  printRollbackInstructions()
  process.exit(0)
}

export { generateRollbackSteps, generateRecoverySteps }
