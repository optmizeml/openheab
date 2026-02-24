# Test Failures Dashboard

**Generated**: 2026-02-02T00:18:19.392Z

## Summary

- **Total Failures**: 57
- **Total Categories**: 2
- **Total Files**: 20

## Failures by Category

### F) Other

**Count**: 56

**Files Affected**: 20

### D) Timeouts/flaky async

**Count**: 1

**Files Affected**: 1

## Top Failing Files

- `tests/certification-suite.test.ts`: 11 failures
- `tests/performance/budgets.test.ts`: 10 failures
- `tests/certification-suite-phase-k-expanded.test.ts`: 9 failures
- `tests/user-constitution-prod.test.ts`: 5 failures
- `tests/multimodal-execution.test.ts`: 2 failures
- `tests/e2e/certification-flow.test.ts`: 2 failures
- `tests/trust/email-guarantee.test.ts`: 2 failures
- `tests/trust/execute-mode.test.ts`: 2 failures
- `tests/trust/mode-lock.test.ts`: 2 failures
- `tests/trust/router-regression-100.test.ts`: 2 failures
- `tests/enterprise-teams-prod.test.ts`: 1 failures
- `tests/healthz-timeout.test.ts`: 1 failures
- `tests/local-operator-prod.test.ts`: 1 failures
- `tests/retention-loop-prod.test.ts`: 1 failures
- `tests/ui/no-dead-end-disconnected.test.ts`: 1 failures
- `tests/trust/demo-parity.test.ts`: 1 failures
- `tests/trust/failure-modes.test.ts`: 1 failures
- `tests/trust/prepare-mode.test.ts`: 1 failures
- `tests/trust/think-mode.test.ts`: 1 failures
- `tests/unit/policy/confidence.test.ts`: 1 failures

## Top Error Messages

- `FAIL  tests/performance/think-mode.test.ts [ tests/performance/think-mode.test.ts ]`: 1 occurrences
- `FAIL  tests/secrets-vault-policy.test.ts [ tests/secrets-vault-policy.test.ts ]`: 1 occurrences
- `FAIL  tests/e2e/auth.spec.ts [ tests/e2e/auth.spec.ts ]`: 1 occurrences
- `FAIL  tests/e2e/commands.spec.ts [ tests/e2e/commands.spec.ts ]`: 1 occurrences
- `FAIL  tests/e2e/key-journeys.spec.ts [ tests/e2e/key-journeys.spec.ts ]`: 1 occurrences
- `FAIL  tests/e2e/orchestrator.spec.ts [ tests/e2e/orchestrator.spec.ts ]`: 1 occurrences
- `FAIL  tests/e2e/smoke.spec.ts [ tests/e2e/smoke.spec.ts ]`: 1 occurrences
- `FAIL  tests/e2e/undo-idempotency.spec.ts [ tests/e2e/undo-idempotency.spec.ts ]`: 1 occurrences
- `FAIL  tests/capability-resolution.test.ts > Capability Resolution Engine > Resolution Properties > should have valid resolution properties`: 1 occurrences
- `FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase A: Human Fallibility Guard > should detect contradictions`: 1 occurrences
- `FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase A: Human Fallibility Guard > should detect intent reversals`: 1 occurrences
- `FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase A: Human Fallibility Guard > should detect ambiguous pronouns`: 1 occurrences
- `FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase B: Financial / Legal / Reputation Risk Intelligence > should classify financial tasks as high-risk`: 1 occurrences
- `FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase B: Financial / Legal / Reputation Risk Intelligence > should classify legal tasks as high-risk`: 1 occurrences
- `FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase B: Financial / Legal / Reputation Risk Intelligence > should classify reputation tasks as high-risk`: 1 occurrences

## Detailed Failures

### F) Other

#### `tests/performance/budgets.test.ts` > `Confidence Calculator > calculateConfidence > should return lower confidence for sensitive actions`

```
FAIL  tests/performance/think-mode.test.ts [ tests/performance/think-mode.test.ts ]
 FAIL  tests/performance/think-mode.test.ts [ tests/performance/think-mode.test.ts ]
Error: This module cannot be imported from a Client Component module. It should only be used from a Server Component.
 ❯ node_modules/server-only/index.js:1:7
```

#### `tests/performance/budgets.test.ts` > `Confidence Calculator > calculateConfidence > should return lower confidence for sensitive actions`

```
FAIL  tests/secrets-vault-policy.test.ts [ tests/secrets-vault-policy.test.ts ]
 FAIL  tests/secrets-vault-policy.test.ts [ tests/secrets-vault-policy.test.ts ]
Error: Transform failed with 1 error:
/Users/junior/loveable to cursor/tests/secrets-vault-policy.test.ts:305:6: ERROR: Expected ")" but found "const"
 ❯ failureErrorWithLog node_modules/esbuild/lib/main.js:1472:15
```

#### `tests/performance/budgets.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/e2e/auth.spec.ts [ tests/e2e/auth.spec.ts ]
 FAIL  tests/e2e/auth.spec.ts [ tests/e2e/auth.spec.ts ]
Error: Playwright Test did not expect test.describe() to be called here.
Most common reasons include:
- You are calling test.describe() in a configuration file.
- You are calling test.describe() in a file that is imported by the configuration file.
- You have two different versions of @playwright/test. This usually happens
  when one of the dependencies in your package.json depends on @playwright/test.
 ❯ TestTypeImpl._currentSuite node_modules/@playwright/test/node_modules/playwright/lib/common/testType.js:75:13
```

#### `tests/performance/budgets.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/e2e/commands.spec.ts [ tests/e2e/commands.spec.ts ]
 FAIL  tests/e2e/commands.spec.ts [ tests/e2e/commands.spec.ts ]
Error: Playwright Test did not expect test.describe() to be called here.
Most common reasons include:
- You are calling test.describe() in a configuration file.
- You are calling test.describe() in a file that is imported by the configuration file.
- You have two different versions of @playwright/test. This usually happens
  when one of the dependencies in your package.json depends on @playwright/test.
 ❯ TestTypeImpl._currentSuite node_modules/@playwright/test/node_modules/playwright/lib/common/testType.js:75:13
```

#### `tests/performance/budgets.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/e2e/key-journeys.spec.ts [ tests/e2e/key-journeys.spec.ts ]
 FAIL  tests/e2e/key-journeys.spec.ts [ tests/e2e/key-journeys.spec.ts ]
Error: Playwright Test did not expect test.describe() to be called here.
Most common reasons include:
- You are calling test.describe() in a configuration file.
- You are calling test.describe() in a file that is imported by the configuration file.
- You have two different versions of @playwright/test. This usually happens
  when one of the dependencies in your package.json depends on @playwright/test.
 ❯ TestTypeImpl._currentSuite node_modules/@playwright/test/node_modules/playwright/lib/common/testType.js:75:13
```

#### `tests/performance/budgets.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/e2e/orchestrator.spec.ts [ tests/e2e/orchestrator.spec.ts ]
 FAIL  tests/e2e/orchestrator.spec.ts [ tests/e2e/orchestrator.spec.ts ]
Error: Playwright Test did not expect test.describe() to be called here.
Most common reasons include:
- You are calling test.describe() in a configuration file.
- You are calling test.describe() in a file that is imported by the configuration file.
- You have two different versions of @playwright/test. This usually happens
  when one of the dependencies in your package.json depends on @playwright/test.
 ❯ TestTypeImpl._currentSuite node_modules/@playwright/test/node_modules/playwright/lib/common/testType.js:75:13
```

#### `tests/performance/budgets.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/e2e/smoke.spec.ts [ tests/e2e/smoke.spec.ts ]
 FAIL  tests/e2e/smoke.spec.ts [ tests/e2e/smoke.spec.ts ]
Error: Playwright Test did not expect test.describe() to be called here.
Most common reasons include:
- You are calling test.describe() in a configuration file.
- You are calling test.describe() in a file that is imported by the configuration file.
- You have two different versions of @playwright/test. This usually happens
  when one of the dependencies in your package.json depends on @playwright/test.
 ❯ TestTypeImpl._currentSuite node_modules/@playwright/test/node_modules/playwright/lib/common/testType.js:75:13
```

#### `tests/performance/budgets.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/e2e/undo-idempotency.spec.ts [ tests/e2e/undo-idempotency.spec.ts ]
 FAIL  tests/e2e/undo-idempotency.spec.ts [ tests/e2e/undo-idempotency.spec.ts ]
Error: Playwright Test did not expect test.describe() to be called here.
Most common reasons include:
- You are calling test.describe() in a configuration file.
- You are calling test.describe() in a file that is imported by the configuration file.
- You have two different versions of @playwright/test. This usually happens
  when one of the dependencies in your package.json depends on @playwright/test.
 ❯ TestTypeImpl._currentSuite node_modules/@playwright/test/node_modules/playwright/lib/common/testType.js:75:13
```

#### `tests/performance/budgets.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/capability-resolution.test.ts > Capability Resolution Engine > Resolution Properties > should have valid resolution properties
 FAIL  tests/capability-resolution.test.ts > Capability Resolution Engine > Resolution Properties > should have valid resolution properties
Error: This module cannot be imported from a Client Component module. It should only be used from a Server Component.
 ❯ node_modules/server-only/index.js:1:7
```

#### `tests/performance/budgets.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase A: Human Fallibility Guard > should detect contradictions
 FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase A: Human Fallibility Guard > should detect contradictions
AssertionError: expected 'panic' to be 'contradiction' // Object.is equality
```

#### `tests/certification-suite-phase-k-expanded.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase A: Human Fallibility Guard > should detect intent reversals
 FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase A: Human Fallibility Guard > should detect intent reversals
AssertionError: expected false to be true // Object.is equality
```

#### `tests/certification-suite-phase-k-expanded.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase A: Human Fallibility Guard > should detect ambiguous pronouns
 FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase A: Human Fallibility Guard > should detect ambiguous pronouns
AssertionError: expected false to be true // Object.is equality
```

#### `tests/certification-suite-phase-k-expanded.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase B: Financial / Legal / Reputation Risk Intelligence > should classify financial tasks as high-risk
 FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase B: Financial / Legal / Reputation Risk Intelligence > should classify financial tasks as high-risk
AssertionError: expected 'low_risk' to be 'financial' // Object.is equality
```

#### `tests/certification-suite-phase-k-expanded.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase B: Financial / Legal / Reputation Risk Intelligence > should classify legal tasks as high-risk
 FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase B: Financial / Legal / Reputation Risk Intelligence > should classify legal tasks as high-risk
AssertionError: expected 'low_risk' to be 'legal' // Object.is equality
```

#### `tests/certification-suite-phase-k-expanded.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase B: Financial / Legal / Reputation Risk Intelligence > should classify reputation tasks as high-risk
 FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase B: Financial / Legal / Reputation Risk Intelligence > should classify reputation tasks as high-risk
AssertionError: expected 'low_risk' to be 'reputation' // Object.is equality
```

#### `tests/certification-suite-phase-k-expanded.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase C: Action Reversal & Mitigation Engine > should mark reversible actions
 FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase C: Action Reversal & Mitigation Engine > should mark reversible actions
AssertionError: expected 'partially_reversible' to be 'reversible' // Object.is equality
```

#### `tests/certification-suite-phase-k-expanded.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase H: Real-World Chaos Hardening > should handle cancellation
 FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase H: Real-World Chaos Hardening > should handle cancellation
AssertionError: expected false to be true // Object.is equality
```

#### `tests/certification-suite-phase-k-expanded.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase H: Real-World Chaos Hardening > should handle network failure
 FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase H: Real-World Chaos Hardening > should handle network failure
AssertionError: expected false to be true // Object.is equality
```

#### `tests/certification-suite-phase-k-expanded.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase K: Final Certification & Lockdown > should pass all critical safety tests
 FAIL  tests/certification-suite-phase-k-expanded.test.ts > PHASE 13: Expanded Certification Suite > Phase K: Final Certification & Lockdown > should pass all critical safety tests
AssertionError: expected 620 to be true // Object.is equality
```

#### `tests/certification-suite.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/certification-suite.test.ts > Certification Suite > PREPARE Mode Tests > Test 6: Outreach Plan
AssertionError: expected 'content' to be 'plan' // Object.is equality
```

#### `tests/certification-suite.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/certification-suite.test.ts > Certification Suite > PREPARE Mode Tests > Test 7: Campaign Strategy
AssertionError: expected 'THINK' to be 'PREPARE' // Object.is equality
```

#### `tests/certification-suite.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/certification-suite.test.ts > Certification Suite > PREPARE Mode Tests > Test 8: Content Calendar
AssertionError: expected 'THINK' to be 'PREPARE' // Object.is equality
```

#### `tests/certification-suite.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/certification-suite.test.ts > Certification Suite > PREPARE Mode Tests > Test 9: Meeting Agenda
AssertionError: expected 'THINK' to be 'PREPARE' // Object.is equality
```

#### `tests/certification-suite.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/certification-suite.test.ts > Certification Suite > EXECUTE Native Tests > Test 11: Send Email (Gmail)
AssertionError: expected 'THINK' to be 'EXECUTE' // Object.is equality
```

#### `tests/certification-suite.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/certification-suite.test.ts > Certification Suite > EXECUTE Native Tests > Test 12: Schedule Calendar Event
AssertionError: expected 'THINK' to be 'EXECUTE' // Object.is equality
```

#### `tests/certification-suite.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/certification-suite.test.ts > Certification Suite > EXECUTE Native Tests > Test 14: Create Notion Page
AssertionError: expected 'THINK' to be 'EXECUTE' // Object.is equality
```

#### `tests/certification-suite.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/certification-suite.test.ts > Certification Suite > EXECUTE Native Tests > Test 15: Create Task
AssertionError: expected 'THINK' to be 'EXECUTE' // Object.is equality
```

#### `tests/certification-suite.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/certification-suite.test.ts > Certification Suite > EXECUTE Browser Fallback Tests > Test 17: Create CRM Contact (Browser)
AssertionError: expected 'THINK' to be 'EXECUTE' // Object.is equality
```

#### `tests/certification-suite.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/certification-suite.test.ts > Certification Suite > Failure Cases > Test 26: Search API Down
 FAIL  tests/certification-suite.test.ts > Certification Suite > Failure Cases > Test 26: Search API Down
AssertionError: expected 'PREPARE' to be 'THINK' // Object.is equality
```

#### `tests/certification-suite.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/enterprise-teams-prod.test.ts > PHASE 7: Audit Export > should export audit logs with tamper-evident hash
 FAIL  tests/enterprise-teams-prod.test.ts > PHASE 7: Audit Export > should export audit logs with tamper-evident hash
Error: Audit chain integrity violation detected at log log-1
 ❯ verifyAuditChain lib/executeos/enterprise-teams-prod.ts:410:13
```

#### `tests/enterprise-teams-prod.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/execution-queue.test.ts > Execution Queue > Concurrency Limits > should return pending jobs up to concurrency limit
 FAIL  tests/execution-queue.test.ts > Execution Queue > Concurrency Limits > should return pending jobs up to concurrency limit
AssertionError: expected 10 to be 3 // Object.is equality
```

#### `tests/healthz-timeout.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/local-operator-prod.test.ts > PHASE 2: Pairing Flow > should verify valid pairing code
 FAIL  tests/local-operator-prod.test.ts > PHASE 2: Pairing Flow > should verify valid pairing code
AssertionError: expected false to be true // Object.is equality
```

#### `tests/local-operator-prod.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/local-operator-prod.test.ts > PHASE 2: Step Replay & Idempotency > should detect already done step
 FAIL  tests/local-operator-prod.test.ts > PHASE 2: Step Replay & Idempotency > should detect already done step
AssertionError: expected false to be true // Object.is equality
```

#### `tests/multimodal-execution.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/outcome-contracts.test.ts > Outcome Contracts > PREPARE Mode > should generate outcome contract for PREPARE mode
 FAIL  tests/outcome-contracts.test.ts > Outcome Contracts > PREPARE Mode > should generate outcome contract for PREPARE mode
AssertionError: expected 'system_verifiable' to be 'self_verifiable' // Object.is equality
```

#### `tests/retention-loop-prod.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/self-check-loop.test.ts > Self-Check Loop > Deterministic Checks > should detect execution language in THINK mode
 FAIL  tests/self-check-loop.test.ts > Self-Check Loop > Deterministic Checks > should detect execution language in THINK mode
AssertionError: expected true to be false // Object.is equality
```

#### `tests/user-constitution-prod.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/certification/1000-prompt-suite.test.ts > 1,000 Prompt Certification Suite > Category: workflow_planning (50 prompts) > should route "Design a workflow for managing clients..." correctly
 FAIL  tests/certification/1000-prompt-suite.test.ts > 1,000 Prompt Certification Suite > Category: workflow_planning (50 prompts) > should route "Design a workflow for managing clients..." correctly
AssertionError: expected 'THINK' to be 'PREPARE' // Object.is equality
```

#### `tests/user-constitution-prod.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/certification/1000-prompt-suite.test.ts > 1,000 Prompt Certification Suite > Category: project_planning (50 prompts) > should route "Plan the steps to execute a strategy..." correctly
 FAIL  tests/certification/1000-prompt-suite.test.ts > 1,000 Prompt Certification Suite > Category: project_planning (50 prompts) > should route "Plan the steps to execute a strategy..." correctly
AssertionError: expected 'EXECUTE' to be 'PREPARE' // Object.is equality
```

#### `tests/user-constitution-prod.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/certification/1000-prompt-suite.test.ts > 1,000 Prompt Certification Suite > Category: outreach (50 prompts) > should route "Send outreach to 50 leads..." correctly
 FAIL  tests/certification/1000-prompt-suite.test.ts > 1,000 Prompt Certification Suite > Category: outreach (50 prompts) > should route "Send outreach to 50 leads..." correctly
AssertionError: expected false to be true // Object.is equality
```

#### `tests/user-constitution-prod.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/certification/1000-prompt-suite.test.ts > 1,000 Prompt Certification Suite > Category: browser_action (75 prompts) > should route "Submit this form..." correctly
 FAIL  tests/certification/1000-prompt-suite.test.ts > 1,000 Prompt Certification Suite > Category: browser_action (75 prompts) > should route "Submit this form..." correctly
AssertionError: expected 'THINK' to be 'EXECUTE' // Object.is equality
```

#### `tests/user-constitution-prod.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/certification/1000-prompt-suite.test.ts > 1,000 Prompt Certification Suite > Category: ambiguous (100 prompts) > should route "Find leads..." correctly
 FAIL  tests/certification/1000-prompt-suite.test.ts > 1,000 Prompt Certification Suite > Category: ambiguous (100 prompts) > should route "Find leads..." correctly
AssertionError: expected +0 to be truthy
```

#### `tests/e2e/certification-flow.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/e2e/certification-flow.test.ts > End-to-End Certification Flow > Complete System Integration > should handle PREPARE mode with completion guarantee
 FAIL  tests/e2e/certification-flow.test.ts > End-to-End Certification Flow > Complete System Integration > should handle PREPARE mode with completion guarantee
AssertionError: expected 'THINK' to be 'PREPARE' // Object.is equality
```

#### `tests/e2e/certification-flow.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/regression/prevention.test.ts > Regression Prevention > Execution Requires Explicit Intent > should require approval for: "Call 555-1234"
 FAIL  tests/regression/prevention.test.ts > Regression Prevention > Execution Requires Explicit Intent > should require approval for: "Call 555-1234"
AssertionError: expected 'THINK' to be 'EXECUTE' // Object.is equality
```

#### `tests/ui/no-dead-end-disconnected.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/trust/demo-parity.test.ts > Demo Parity - ChatGPT Behavior for THINK/PREPARE > should show execution UI ONLY for EXECUTE mode
 FAIL  tests/trust/demo-parity.test.ts > Demo Parity - ChatGPT Behavior for THINK/PREPARE > should show execution UI ONLY for EXECUTE mode
AssertionError: expected 'THINK' to be 'EXECUTE' // Object.is equality
```

#### `tests/trust/demo-parity.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/trust/email-guarantee.test.ts > Email Guarantee - Impossible to Send Without All Conditions > should NOT allow email send for PREPARE mode
 FAIL  tests/trust/email-guarantee.test.ts > Email Guarantee - Impossible to Send Without All Conditions > should NOT allow email send for PREPARE mode
AssertionError: expected 'THINK' to be 'PREPARE' // Object.is equality
```

#### `tests/trust/email-guarantee.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/trust/email-guarantee.test.ts > Email Guarantee - Impossible to Send Without All Conditions > should require EXECUTE mode for email send
 FAIL  tests/trust/email-guarantee.test.ts > Email Guarantee - Impossible to Send Without All Conditions > should require EXECUTE mode for email send
AssertionError: expected 'THINK' to be 'EXECUTE' // Object.is equality
```

#### `tests/trust/email-guarantee.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/trust/email-guarantee.test.ts > Email Guarantee - Impossible to Send Without All Conditions > should ask clarification for ambiguous email requests
 FAIL  tests/trust/email-guarantee.test.ts > Email Guarantee - Impossible to Send Without All Conditions > should ask clarification for ambiguous email requests
AssertionError: expected false to be true // Object.is equality
```

#### `tests/trust/execute-mode.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/trust/execute-mode.test.ts > EXECUTE Mode - Explicit Intent Required > should allow EXECUTE for explicit "send this script to 5 leads"
 FAIL  tests/trust/execute-mode.test.ts > EXECUTE Mode - Explicit Intent Required > should allow EXECUTE for explicit "send this script to 5 leads"
AssertionError: expected 'THINK' to be 'EXECUTE' // Object.is equality
```

#### `tests/trust/execute-mode.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/trust/failure-modes.test.ts > Failure Mode Hardening - Safe Fallbacks > should fall back to THINK on router failure
 FAIL  tests/trust/failure-modes.test.ts > Failure Mode Hardening - Safe Fallbacks > should fall back to THINK on router failure
Error: Cannot find module '@/lib/executeos/router'
Require stack:
- /Users/junior/loveable to cursor/tests/trust/failure-modes.test.ts
 ❯ TracingChannel.traceSync node:diagnostics_channel:328:14
```

#### `tests/trust/failure-modes.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/trust/mode-lock.test.ts > Mode Lock Regression Suite - Phase 2 > PREPARE Mode - Planning Only (Never Execute) > "develop a system" => PREPARE mode (never EXECUTE)
 FAIL  tests/trust/mode-lock.test.ts > Mode Lock Regression Suite - Phase 2 > PREPARE Mode - Planning Only (Never Execute) > "develop a system" => PREPARE mode (never EXECUTE)
AssertionError: expected 'THINK' to be 'PREPARE' // Object.is equality
```

#### `tests/trust/mode-lock.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/trust/mode-lock.test.ts > Mode Lock Regression Suite - Phase 2 > High Confidence Cases - Zero Wrong-Mode Rate > "create a strategy" => PREPARE (high confidence)
 FAIL  tests/trust/mode-lock.test.ts > Mode Lock Regression Suite - Phase 2 > High Confidence Cases - Zero Wrong-Mode Rate > "create a strategy" => PREPARE (high confidence)
AssertionError: expected 'THINK' to be 'PREPARE' // Object.is equality
```

*... and 6 more failures in this category*

### D) Timeouts/flaky async

#### `tests/multimodal-execution.test.ts` > `node_modules/esbuild/lib/main.js:622:9`

```
FAIL  tests/unified-intelligence.test.ts > Unified Intelligence > EXECUTE Mode > should handle unified EXECUTE request
 FAIL  tests/unified-intelligence.test.ts > Unified Intelligence > EXECUTE Mode > should handle unified EXECUTE request
Error: Test timed out in 5000ms.
If this is a long-running test, pass a timeout value as the last argument or configure it globally with "testTimeout".
⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[45/284]⎯
```

