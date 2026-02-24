#!/usr/bin/env tsx
/**
 * PROTOCOL GUARDIAN — Pre-Deploy Hook
 * Runs guardian audit before deployment.
 * Exits with code 1 if status != healthy, blocking deployment.
 */

import { runFullGuardianAudit } from '../lib/guardian/orchestrator'

async function main() {
  console.log('[Protocol Guardian] Running pre-deploy audit...')
  
  try {
    const report = await runFullGuardianAudit('deploy')
    
    console.log(`[Protocol Guardian] Status: ${report.status}`)
    console.log(`[Protocol Guardian] Summary:`, report.summary)
    
    if (report.status !== 'healthy') {
      console.error('[Protocol Guardian] ❌ DEPLOYMENT BLOCKED')
      console.error(`[Protocol Guardian] Reason: ${report.recommended_action}`)
      console.error(`[Protocol Guardian] Violations:`)
      
      for (const check of report.checks) {
        if (check.result === 'fail') {
          console.error(`  - ${check.name}: ${check.description} (${check.severity})`)
        }
      }
      
      process.exit(1)
    }
    
    console.log('[Protocol Guardian] ✅ All checks passed. Deployment approved.')
    process.exit(0)
  } catch (e) {
    console.error('[Protocol Guardian] Audit failed:', e)
    process.exit(1)
  }
}

main()
