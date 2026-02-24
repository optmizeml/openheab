#!/usr/bin/env tsx
/**
 * CI Core Tests (Tier 1) — MUST be green for deploy.
 * 
 * Includes ONLY:
 * - TRUST invariants (content≠execution, approvals, stop-all, email guarantee)
 * - Execution governor + permission gating
 * - Contract tests for API routes
 * - Server/client boundary tests
 * - Critical mocks (supabase chain, openai mock correctness)
 * - Connector health unit tests (deterministic only)
 * - Regression tests for known incidents
 * 
 * Excludes:
 * - Large certification suites
 * - Model-dependent tests (real API calls)
 * - Heavy eval harnesses
 * - Research/hallucination tests
 */

import { spawnSync } from 'child_process'
import { join } from 'path'

const CI_CORE_FILES = [
  // TRUST invariants
  'tests/trust/task-type-gate-paths.test.ts',
  'tests/trust/task-filter.test.ts',
  'tests/trust/email-guarantee.test.ts',
  'tests/trust/governor.test.ts',
  'tests/trust/execution-governor.test.ts',
  'tests/trust/smoke.test.ts',
  'tests/trust/execute-mode.test.ts',
  'tests/trust/assist-mode-never-autoruns.test.ts',
  'tests/trust/intent-receipt-always-emitted.test.ts',
  'tests/trust/high-risk-plan-requires-approval.test.ts',
  'tests/trust/execute-mode-high-risk-forces-approval.test.ts',
  'tests/trust/failure-modes.test.ts',
  'tests/trust/permission-enforcement.test.ts',
  'tests/trust/jarvis-execution-ladder.test.ts',
  'tests/trust/permission-bundles.test.ts',
  'tests/trust/trace-no-secrets.test.ts',
  'tests/trust/step-contracts.no-drift.test.ts',
  'tests/trust/trace-includes-contract-no-secrets.test.ts',
  'tests/trust/intent-plan-lock.never-executes-on-mismatch.test.ts',
  'tests/trust/intent-plan-lock.regression-prompts.test.ts',
  'tests/trust/action-selector.regression-100.test.ts',
  'tests/trust/step-because.contract.test.ts',
  'tests/executeos/capability-registry.contract.test.ts',
  'tests/skills/skill-runner-and-recipes.test.ts',
  'tests/onboarding/first-win-receipt.test.ts',
  'tests/always-on-trust.test.ts',
  
  // Execution safety
  'tests/execution/proof-required.test.ts',
  'tests/execution/resume-idempotency.test.ts',
  'tests/execution/needs-you-resume.test.ts',
  'tests/execution/governor-caps-idempotency.test.ts',
  'tests/execution/voice-proof.test.ts',
  'tests/execution/sse-resume.test.ts',
  
  // Contracts (API routes)
  'tests/contracts/api-routes.test.ts',
  'tests/contracts/goals-api.test.ts',
  'tests/contracts/verify-prod-env.migrations.test.ts',
  'tests/contracts/verify-prod-env.launch-migrations.test.ts',
  
  // Boundaries
  'tests/boundaries/server-only-imports.test.ts',
  'tests/boundaries/static-safety.test.ts',
  
  // Unit tests (deterministic only)
  'tests/unit/policy/risk-reason-codes.test.ts',
  'tests/unit/policy/confidence.test.ts',
  'tests/unit/utils/locks.test.ts',
  
  // Regression
  'tests/regression/',
  
  // Perf (streaming/SSE budget constants)
  'tests/perf/streaming-budgets.test.ts',
  // Speed to first output (1500ms contract, plan_preview, draft-first)
  'tests/speed-first-output.test.ts',
  
  // UI (no dead-end, disconnected fallback)
  'tests/ui/no-dead-end-disconnected.test.ts',
  'tests/ui/os-feel-smoke.test.ts',
  'tests/ui/clarify-intent-flow.smoke.test.ts',
  'tests/ui/os-state-machine.smoke.test.ts',
  'tests/ui/approval-panel.flow.test.tsx',
  'tests/ui/intent-receipt-banner.smoke.test.ts',
  'tests/ui/widgets-deterministic.smoke.test.tsx',

  // Demo (routing correctness)
  'tests/demo/conversation-handler.test.ts',
  // Open-world planning (dynamic capability list, OPEN_WORLD steps, CRE resolution)
  'tests/executeos/open-world-planning.test.ts',
  'tests/executeos/proof-normalize.test.ts',
  'tests/executeos/introspection-produced-on-browser-run.test.ts',
  
  // Launch blockers (gate invariants)
  'tests/launch-blockers.test.ts',
  // Billing (credits/caps enforcement)
  'tests/billing/usage-enforcement.test.ts',
  'tests/billing/launch-monetization.test.ts',
  'tests/billing/launch-monetization-hardening.test.ts',
  'tests/billing/refresh-plan.contract.test.ts',
  'tests/stripe/webhook.plan-update.test.ts',
  'tests/launch/blockers-gate.contract.test.ts',
  'tests/browser/introspection-request-flow.test.ts',
  'tests/browser/introspection-request-durable.test.ts',
  'tests/browser/operator-self-heal.contract.test.ts',
  'tests/browser/health-api.contract.test.ts',
  'tests/ui/receipt-recovery.smoke.test.tsx',
  // Execution feedback model (perception guarantees)
  'tests/ui/execution-feedback-model.test.ts',
  // JIT connector & health contract
  'tests/connector-jit-health.test.ts',
  // Responsibility confirmation
  'tests/responsibility-confirmation.test.ts',
  // Profile + artifacts
  'tests/profile/profile-api.test.ts',
  'tests/artifacts/redact.test.ts',
  'tests/artifacts/public-redaction.worstcase.test.ts',
  // Rate limit
  'tests/rate-limit/artifacts.test.ts',
  'tests/rate-limit/delegation-intake.test.ts',
  // Delegation
  'tests/delegation/approval-invariants.test.ts',
  // Share modal
  'tests/ui/share-modal.hardening.test.tsx',
]

const root = process.cwd()
const args = ['vitest', 'run', ...CI_CORE_FILES]

console.log('[CI CORE] Running', CI_CORE_FILES.length, 'test files/suites...')
const result = spawnSync('npx', args, {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, CI: 'true' },
})

if (result.status !== 0) {
  console.error('[CI CORE] FAILED')
  process.exit(1)
}

console.log('[CI CORE] All tests passed')
process.exit(0)
