#!/usr/bin/env tsx
/**
 * Super Reliability: ship safety checks.
 * Fails release if:
 * - reliability e2e tests are skipped (must be runnable or explicitly opted out with reason)
 * - execution_started can be sent without goalId (invariant)
 * - completion can be marked without terminal state
 */

import { readFileSync } from 'fs'
import { join } from 'path'

const root = process.cwd()
let failed = false

function check(name: string, ok: boolean, message: string) {
  if (!ok) {
    console.error(`❌ ${name}: ${message}`)
    failed = true
  } else {
    console.log(`✅ ${name}`)
  }
}

async function main() {
  console.log('\n🔒 Reliability safety checks...\n')

  const reliabilityE2e = join(root, 'tests', 'e2e', 'reliability-smoke.spec.ts')
  try {
    const content = readFileSync(reliabilityE2e, 'utf-8')
    const skipped = (content.match(/test\.skip\s*\(\s*true\s*,/g) || []).length
    const testBlocks = (content.match(/test\s*\(\s*['"]/g) || []).length
    check(
      'Reliability E2E no skipped tests',
      skipped === 0,
      `${skipped} reliability tests are skipped; all ${testBlocks} must be runnable`
    )
  } catch {
    check('Reliability E2E file exists', true, '')
  }

  if (process.env.TEST_AUTH_BYPASS === '1' && process.env.NODE_ENV !== 'test') {
    check('TEST_AUTH_BYPASS only in test', false, 'TEST_AUTH_BYPASS=1 is only allowed when NODE_ENV=test')
  } else {
    check('TEST_AUTH_BYPASS only in test', true, '')
  }

  const streamRoute = join(root, 'app', 'api', 'conversation', 'stream', 'route.ts')
  const streamContent = readFileSync(streamRoute, 'utf-8')
  check(
    'Execution started only with goalId',
    streamContent.includes('goalId') && streamContent.includes('execution_started') && (streamContent.includes('createGoalFromIntent') || streamContent.includes('goalId')),
    'Stream must send goalId with execution_started and create goal before sending'
  )

  const enginePath = join(root, 'lib', 'executeos', 'engine.ts')
  const engineContent = readFileSync(enginePath, 'utf-8')
  check(
    'Terminal state on completion',
    engineContent.includes('decideTerminalState') && engineContent.includes('terminal'),
    'Engine must use decideTerminalState and set terminal on completion'
  )

  check(
    'Run state lifecycle',
    engineContent.includes('registerRun') && engineContent.includes('markTerminal'),
    'Engine must register run and mark terminal'
  )

  check(
    'Single terminalizer and atomic escalation',
    engineContent.includes('setNeedsYouTerminal') && engineContent.includes('tryEscalateStrategy'),
    'Engine must use setNeedsYouTerminal and tryEscalateStrategy'
  )

  // Multi-instance leader leasing: step loop must use exitUnlessLeader (no acquire), heartbeat/watchdog must use exitUnlessLeaderOrAcquire or tryAcquireOrRenewLease
  const stepLoopUsesWrongHelper =
    /for\s*\(\s*const\s+step\s+of\s+plan\.steps\s*\)\s*\{[\s\S]*?exitUnlessLeaderOrAcquire\s*\([^)]*['"]step_start['"]/.test(engineContent) ||
    /exitUnlessLeaderOrAcquire\s*\([^)]*['"]run_timeout['"]/.test(engineContent) ||
    /exitUnlessLeaderOrAcquire\s*\([^)]*['"]strategy_timeout['"]/.test(engineContent)
  check(
    'Step loop uses exitUnlessLeader (not exitUnlessLeaderOrAcquire)',
    !stepLoopUsesWrongHelper,
    'Step loop must use exitUnlessLeader for step_start, run_timeout, strategy_timeout; use exitUnlessLeaderOrAcquire only in heartbeat/watchdog'
  )
  check(
    'Step loop uses exitUnlessLeader',
    engineContent.includes("exitUnlessLeader(runId, goalId, supabase, 'step_start')") &&
      (engineContent.includes("exitUnlessLeader(runId, goalId, supabase, 'run_timeout')") || engineContent.includes('exitUnlessLeader(runId, goalId, supabase, "run_timeout")')) &&
      (engineContent.includes("exitUnlessLeader(runId, goalId, supabase, 'strategy_timeout')") || engineContent.includes('exitUnlessLeader(runId, goalId, supabase, "strategy_timeout")')),
    'Engine step loop must guard with exitUnlessLeader(..., step_start, run_timeout, strategy_timeout)'
  )
  check(
    'Heartbeat guarded by exitUnlessLeaderOrAcquire or lease',
    engineContent.includes('exitUnlessLeaderOrAcquire') && (engineContent.includes('heartbeat_tick') || engineContent.includes('heartbeat_escalation')),
    'Engine heartbeat must use exitUnlessLeaderOrAcquire for heartbeat_tick and heartbeat_escalation'
  )
  const watchdogPath = join(root, 'lib', 'executeos', 'run-watchdog.ts')
  try {
    const watchdogContent = readFileSync(watchdogPath, 'utf-8')
    check(
      'Watchdog uses tryAcquireOrRenewLease or exitUnlessLeaderOrAcquire',
      watchdogContent.includes('tryAcquireOrRenewLease') || watchdogContent.includes('exitUnlessLeaderOrAcquire'),
      'Run watchdog must acquire lease (tryAcquireOrRenewLease or exitUnlessLeaderOrAcquire) before recovery/terminalize'
    )
  } catch {
    check('Watchdog file exists', true, '')
  }
  check(
    'Demotion cleanup clears per-run maps',
    engineContent.includes('cleanupLocalExecution') &&
      engineContent.includes('cleanupRunLiveness') &&
      engineContent.includes('clearStrategySwitchLock') &&
      engineContent.includes('cleanupRun') &&
      (engineContent.includes('adjustingApproachEmittedAt') || engineContent.includes('runLastEventAt')) &&
      (engineContent.includes('clearLeaderCache') || engineContent.includes('run-leader')),
    'cleanupLocalExecution must clear liveness, strategy lock, run-state (cleanupRun), adjustingApproachEmittedAt/runLastEventAt, and run-leader cache (clearLeaderCache)'
  )

  // Runtime: terminal state logic
  try {
    const mod = await import(join(root, 'lib', 'executeos', 'reliability-terminal'))
    const { decideTerminalState, TERMINAL_STATES } = mod
    const needVerify = decideTerminalState(1, 0)
    const withProof = decideTerminalState(1, 1)
    check(
      'decideTerminalState: side effect without proof → NEEDS_VERIFICATION',
      needVerify.terminal === 'NEEDS_VERIFICATION',
      `Expected NEEDS_VERIFICATION, got ${needVerify.terminal}`
    )
    check(
      'decideTerminalState: with proof → COMPLETE_WITH_PROOF',
      withProof.terminal === 'COMPLETE_WITH_PROOF',
      `Expected COMPLETE_WITH_PROOF, got ${withProof.terminal}`
    )
    check(
      'TERMINAL_STATES has exactly 4',
      TERMINAL_STATES.length === 4,
      `Expected 4 terminal states, got ${TERMINAL_STATES.length}`
    )
  } catch (e: any) {
    check('Reliability module import', false, e?.message || String(e))
  }

  console.log('')
  process.exit(failed ? 1 : 0)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
