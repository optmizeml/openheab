#!/usr/bin/env tsx
/**
 * Emergency Rollback Script — Single command rollback
 * 
 * Disables autopilot globally, sets rollout_percentage = 0 for all flags,
 * locks all breakers open, enables safe mode.
 */

import { readFileSync } from 'fs'
import { join } from 'path'

const RUNBOOKS_PATH = join(process.cwd(), 'docs/RUNBOOKS.md')

function printEmergencyRollbackInstructions() {
  console.log('='.repeat(80))
  console.log('EMERGENCY ROLLBACK INSTRUCTIONS')
  console.log('='.repeat(80))
  console.log('')
  console.log('⚠️  WARNING: These commands DO NOT auto-execute.')
  console.log('⚠️  Review each step before executing in production.')
  console.log('')

  console.log('STEP 1: Disable autopilot globally')
  console.log('')
  console.log('  SQL:')
  console.log('  UPDATE autopilot_policies SET enabled = false;')
  console.log('')

  console.log('STEP 2: Set rollout_percentage = 0 for all feature flags')
  console.log('')
  console.log('  SQL:')
  console.log('  UPDATE feature_flags SET rollout_percentage = 0, enabled_globally = false;')
  console.log('')

  console.log('STEP 3: Lock all circuit breakers open')
  console.log('')
  console.log('  SQL:')
  console.log('  UPDATE provider_circuit_breakers')
  console.log('  SET state = \'locked_open\',')
  console.log('      locked_at = NOW(),')
  console.log('      lock_reason = \'Emergency rollback\'')
  console.log('  WHERE state IN (\'open\', \'half_open\');')
  console.log('')

  console.log('STEP 4: Enable safe mode')
  console.log('')
  console.log('  Environment Variable:')
  console.log('  EXECUTION_SAFE_MODE=1')
  console.log('')
  console.log('  Or via SQL (if stored in DB):')
  console.log('  UPDATE system_protocol_mode')
  console.log('  SET mode = \'degraded\',')
  console.log('      reason = \'Emergency rollback — safe mode enabled\'')
  console.log('  WHERE id = \'singleton\';')
  console.log('')

  console.log('STEP 5: Set global kill switch')
  console.log('')
  console.log('  Environment Variable:')
  console.log('  EXECUTION_DISABLE_ALL=1')
  console.log('')

  console.log('STEP 6: Disable all org feature overrides')
  console.log('')
  console.log('  SQL:')
  console.log('  UPDATE org_feature_overrides SET forced_enabled = false;')
  console.log('')

  console.log('='.repeat(80))
  console.log('VERIFICATION')
  console.log('='.repeat(80))
  console.log('')
  console.log('After rollback, verify:')
  console.log('')
  console.log('  1. Autopilot disabled:')
  console.log('     SELECT COUNT(*) FROM autopilot_policies WHERE enabled = true;')
  console.log('     Expected: 0')
  console.log('')
  console.log('  2. Feature flags at 0%:')
  console.log('     SELECT key, rollout_percentage FROM feature_flags WHERE rollout_percentage > 0;')
  console.log('     Expected: 0 rows')
  console.log('')
  console.log('  3. Circuit breakers locked:')
  console.log('     SELECT COUNT(*) FROM provider_circuit_breakers WHERE state = \'locked_open\';')
  console.log('     Expected: > 0 (if any were open)')
  console.log('')
  console.log('  4. Safe mode enabled:')
  console.log('     Check EXECUTION_SAFE_MODE env var = 1')
  console.log('     Check guardian mode = degraded')
  console.log('')
  console.log('  5. Global kill switch:')
  console.log('     Check EXECUTION_DISABLE_ALL env var = 1')
  console.log('')

  console.log('='.repeat(80))
  console.log('RECOVERY STEPS (after incident resolved)')
  console.log('='.repeat(80))
  console.log('')
  console.log('  1. Remove global kill switch:')
  console.log('     unset EXECUTION_DISABLE_ALL')
  console.log('')
  console.log('  2. Disable safe mode:')
  console.log('     unset EXECUTION_SAFE_MODE')
  console.log('')
  console.log('  3. Reset guardian mode:')
  console.log('     UPDATE system_protocol_mode SET mode = \'normal\', reason = \'Recovery\' WHERE id = \'singleton\';')
  console.log('')
  console.log('  4. Reset circuit breakers (via admin endpoint):')
  console.log('     POST /api/internal/circuit/reset')
  console.log('     Body: { "organization_id": "...", "provider": "..." }')
  console.log('')
  console.log('  5. Gradually re-enable features:')
  console.log('     - Re-enable autopilot for specific orgs')
  console.log('     - Gradually increase feature flag rollout percentages')
  console.log('     - Monitor error budgets')
  console.log('')

  if (require('fs').existsSync(RUNBOOKS_PATH)) {
    console.log('For detailed runbooks, see: docs/RUNBOOKS.md')
  }
}

if (require.main === module) {
  printEmergencyRollbackInstructions()
  process.exit(0)
}

export { printEmergencyRollbackInstructions }
