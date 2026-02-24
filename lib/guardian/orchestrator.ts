/**
 * PROTOCOL GUARDIAN — Orchestrator
 * Runs all checks, computes mode transitions, and generates integrity reports.
 */

import { createClient } from '@/lib/supabase/server'
import { setSystemProtocolMode } from './mode'
import type { ProtocolIntegrityReport, ProtocolStatus, GuardianContext } from './types'
import { checkRealityConsistency } from './checks/reality-consistency'
import { checkFinalityMonotonicity } from './checks/finality-monotonicity'
import { checkCanonicalOriginRequirement } from './checks/canonical-origin'
import { checkVerificationIndependence } from './checks/verification-independence'
import { checkAssumptionLiabilityGuarantee } from './checks/assumption-liability'
import { checkRelianceSafety } from './checks/reliance-safety'
import { checkDerivedStateConsistency } from './checks/derived-consistency'
import { checkLedgerImmutability } from './checks/ledger-immutability'
import { checkPredictionSafety } from './checks/prediction-safety'
import { checkConvergenceIntegrity } from './checks/convergence-integrity'
import { checkStatePrimitiveCompliance } from './checks/state-primitive-compliance'
import { checkExecutionPlaneSafety } from './checks/execution-plane-safety'
import { checkSkillSafety } from './checks/skill-safety'
import { computeConstitutionalHash, getActiveProtocolHash } from '@/lib/governance/constitution-hash'

/**
 * Run full guardian audit.
 */
export async function runFullGuardianAudit(context: GuardianContext): Promise<ProtocolIntegrityReport> {
  // SECTION 6: Guardian Integration - Check constitutional hash before other checks
  const currentHash = await computeConstitutionalHash()
  const activeHash = await getActiveProtocolHash()
  
  // Get pending versions
  const supabase = await createClient()
  const { data: pendingVersion } = await supabase
    .from('protocol_versions')
    .select('id, status')
    .in('status', ['proposed', 'pending_activation'])
    .limit(1)
    .maybeSingle()
  
  const hasPendingVersion = !!pendingVersion
  
  // If hash mismatch AND no pending version → fatal violation
  if (activeHash && currentHash !== activeHash && !hasPendingVersion) {
    const hashCheck = {
      name: 'constitutional_hash_integrity',
      result: 'fail' as const,
      severity: 'fatal' as const,
      description: `Constitutional hash mismatch detected. Current: ${currentHash.substring(0, 16)}..., Active: ${activeHash.substring(0, 16)}.... Silent rule modification detected.`,
      details: {
        current_hash: currentHash,
        active_hash: activeHash,
      },
    }
    
    // Halt system immediately
    await setSystemProtocolMode({
      mode: 'halted',
      reason: 'Constitutional hash mismatch - silent rule modification detected',
    })
    
    // Return report with fatal violation
    return {
      status: 'halted',
      summary: {
        fatal: 1,
        critical: 0,
        warning: 0,
        info: 0,
      },
      checks: [hashCheck],
      recommended_action: 'System halted. Constitutional rules have been modified without upgrade proposal.',
      checked_at: new Date().toISOString(),
      created_by_context: context,
    }
  }
  
  // Run all checks
  const checks = await Promise.all([
    checkRealityConsistency(),
    checkFinalityMonotonicity(),
    checkCanonicalOriginRequirement(),
    checkVerificationIndependence(),
    checkAssumptionLiabilityGuarantee(),
    checkRelianceSafety(),
    checkDerivedStateConsistency(),
    checkLedgerImmutability(),
    checkPredictionSafety(), // SECTION 8: Prediction Safety Guarantee
    checkConvergenceIntegrity(), // ECL SECTION 8: Convergence Integrity
    checkStatePrimitiveCompliance(), // STEP 7: Guardian enforcement for OperationalState-only responses
    checkExecutionPlaneSafety(), // Execution plane: no execution when assumed/must_rely/irreversible
    checkSkillSafety(), // Operator skills: no forbidden execution; templates allowed placeholders only
  ])
  
  // Compute summary
  const summary = {
    fatal: checks.filter(c => c.severity === 'fatal' && c.result === 'fail').length,
    critical: checks.filter(c => c.severity === 'critical' && c.result === 'fail').length,
    warning: checks.filter(c => c.severity === 'warning' && c.result === 'fail').length,
    info: checks.filter(c => c.severity === 'info' || c.result === 'pass').length,
  }
  
  // Determine status based on severity
  let status: ProtocolStatus = 'healthy'
  let highestSeverity: 'info' | 'warning' | 'critical' | 'fatal' = 'info'
  
  if (summary.fatal > 0) {
    status = 'halted'
    highestSeverity = 'fatal'
  } else if (summary.critical > 0) {
    status = 'unsafe'
    highestSeverity = 'critical'
  } else if (summary.warning > 5) { // Threshold for degraded
    status = 'degraded'
    highestSeverity = 'warning'
  } else {
    status = 'healthy'
    highestSeverity = 'info'
  }
  
  // Determine recommended action
  let recommendedAction: string | undefined
  if (status === 'halted') {
    recommendedAction = 'System halted. Fix fatal violations before resuming operations.'
  } else if (status === 'unsafe') {
    recommendedAction = 'System unsafe. Critical violations detected. Fast path and assumptions disabled.'
  } else if (status === 'degraded') {
    recommendedAction = 'System degraded. Multiple warnings detected. Review and resolve.'
  }
  
  const report: ProtocolIntegrityReport = {
    status,
    summary,
    checks,
    recommended_action: recommendedAction,
    checked_at: new Date().toISOString(),
    created_by_context: context,
  }
  
  // Store report
  await storeIntegrityReport(report)
  
  // Update system mode
  await updateSystemModeFromReport(report)
  
  return report
}

/**
 * Store integrity report in database.
 */
async function storeIntegrityReport(report: ProtocolIntegrityReport): Promise<void> {
  const supabase = await createClient()
  
  const breachCount = report.summary.fatal + report.summary.critical + report.summary.warning
  
  await supabase.from('protocol_integrity_reports').insert({
    checked_at: report.checked_at,
    status: report.status,
    breach_count: breachCount,
    highest_severity: report.summary.fatal > 0 ? 'fatal' : 
                      report.summary.critical > 0 ? 'critical' :
                      report.summary.warning > 0 ? 'warning' : 'info',
    report_json: report,
    created_by_context: report.created_by_context,
  })
}

/**
 * Update system protocol mode based on report.
 */
async function updateSystemModeFromReport(report: ProtocolIntegrityReport): Promise<void> {
  let mode: 'normal' | 'degraded' | 'unsafe' | 'halted' = 'normal'
  let reason = 'Protocol integrity verified'
  
  if (report.status === 'halted') {
    mode = 'halted'
    reason = `Fatal violations detected: ${report.summary.fatal} fatal breach(es)`
  } else if (report.status === 'unsafe') {
    mode = 'unsafe'
    reason = `Critical violations detected: ${report.summary.critical} critical breach(es)`
  } else if (report.status === 'degraded') {
    mode = 'degraded'
    reason = `Degraded state: ${report.summary.warning} warning(s)`
  } else {
    mode = 'normal'
    reason = 'All protocol checks passed'
  }
  
  await setSystemProtocolMode({ mode, reason })
}
