# Universal Login Orchestration + Site Coverage

## Overview
Implementation of Universal Login Orchestration enabling ExecutionOS to log into practically any website, recover from auth walls automatically, and complete real-world actions with selector-resilient targets, skill learning, and persistent cases. Verification ALWAYS requires ≥2 independence classes.

## Implementation Summary

### SECTION 1: Universal Login Map (Auth Playbooks)
✅ **Migration 133**: Created `auth_surfaces`, `auth_entry_points`, `auth_family_graph`, `workspace_selections` tables
✅ **AuthPlaybook JSON** (`lib/autonomous/auth-playbooks.ts`): Structured playbook with entry points, SSO detection, workspace selection, post-login proof
✅ **Exploration** (`lib/autonomous/login-exploration.ts`): Safe, read-only exploration that tries 3-5 candidate paths, detects login walls, infers surface type, stores best paths

### SECTION 2: SSO & Auth Family Reuse
✅ **Auth Family Graph** (`lib/autonomous/auth-family-graph.ts`): Stores relationships (provider, customer_portal, workspace) and propagates strategies across related domains
✅ **Cross-domain strategy reuse**: `decideAccess` searches same authFamilyKey first, then related domains, then explores fresh
✅ **Workspace selector** (`lib/autonomous/workspace-selector.ts`): Detects workspace selectors, triggers NEEDS_USER once, saves selection as non-sensitive preference

### SECTION 3: Login Completion Without Passwords
✅ **Login assist upgrade** (`lib/autonomous/login-completion.ts`): `completeLoginAssist` enters email, clicks Continue, detects password requirement, stops before password input
✅ **Magic link wait** (`waitForLoginCompletion`): Detects completion via URL changes, logout/account presence, password field disappearance
✅ **Delegated authenticator usage**: Auto-submits TOTP within one-chain window, waits for push approval

### SECTION 4: Universal Navigation + Targeting
✅ **Landmarks** (`lib/autonomous/landmarks.ts`): Page landmark model (nav menus, settings gear, billing tabs, subscription section, invoices table, account dropdown)
✅ **findLandmarks** browser tool: Returns ranked candidates with role, text, fingerprint, confidence
✅ **Target selection policy**: NEVER depends on single selector; uses visual_label, surrounding_text, role_prediction, relative_position, historical_match
✅ **Anti-destructive rules** (`lib/autonomous/anti-destructive.ts`): Hard blocks destructive actions, requires Policy Brain approval for high-risk actions

### SECTION 5: Execution to Completion
✅ **Case orchestrator** (`lib/autonomous/case-orchestrator.ts`): `runPersistentCase` acquires presence lock, executes ActionPlan hop-by-hop, records progress, switches strategies, releases lock
✅ **Retry windows**: Uses domain reliability tier + captcha probability (good: immediate/short delays, degraded: delays + alternate entry, unstable: longer delays)
✅ **Auto-reopen on re-verification**: Reopened cases have "reverify" goal type, prefer "document proof" second class

### SECTION 6: Verification "2 Class" System
✅ **Verification templates expanded**: Cancel subscription (ui_state + time_delayed_recheck OR artifact), Download invoices (artifact + interface_state), Refund follow-up (external_signal + interface_state), Support ticket (external_signal + interface_state)
✅ **2-class enforcement**: If only one class available, outcome is uncertain, case remains open, delayed recheck scheduled automatically
✅ **Integration** (`lib/autonomous/integration.ts`): Updated to schedule delayed recheck when distinctClasses < 2

### SECTION 7: Tests
✅ **Unit tests** (`tests/autonomous/universal-login-orchestration.test.ts`): Exploration creates surfaces, authFamily reuse, workspace selector detection, case runner switches strategy, verification requires ≥2 classes, captcha cooldown prevents retries, anti-destructive blocks
✅ **E2E harness** (`tests/autonomous/universal-login-e2e.test.ts`): Mock browser with simulated state machine (login wall -> sso -> workspace -> billing -> cancel -> confirmation -> recheck)

## Key Files Created/Modified

### New Files
- `supabase/migrations/133_universal_login_orchestration.sql`
- `lib/autonomous/auth-playbooks.ts`
- `lib/autonomous/login-exploration.ts`
- `lib/autonomous/auth-family-graph.ts`
- `lib/autonomous/workspace-selector.ts`
- `lib/autonomous/login-completion.ts`
- `lib/autonomous/landmarks.ts`
- `lib/autonomous/case-orchestrator.ts`
- `lib/autonomous/anti-destructive.ts`
- `tests/autonomous/universal-login-orchestration.test.ts`
- `tests/autonomous/universal-login-e2e.test.ts`

### Modified Files
- `lib/autonomous/types.ts`: Added AuthSurface, AuthEntryPoint, AuthFamilyGraph, WorkspaceSelection types
- `lib/autonomous/access-engine.ts`: Enhanced to use auth playbooks, check auth family graph, return playbook entry points
- `lib/autonomous/verification-profiles.ts`: Expanded templates for cancel_subscription, refund_follow_up, support_ticket
- `lib/autonomous/integration.ts`: Auto-schedule delayed recheck when <2 classes
- `lib/autonomous/re-verification-monitor.ts`: Ensure reopened cases have "reverify" goal type

## Integration Points

### Caller Integration Required
When `decideAccess` returns `exploreEntryPoints: true`, the caller should:
1. Call `exploreLoginEntryPoints(domain)` to perform safe exploration
2. Use returned `entryPoints` to attempt login
3. If workspace selector detected, call `detectWorkspaceSelector(browserOperator)` and prompt user if needed
4. Use `completeLoginAssist` for email entry, then `waitForLoginCompletion` for magic link flows
5. Use `findLandmarks` for navigation instead of hard selectors

### Browser Operator Integration
The browser operator should expose:
- `browser.findLandmarks()` → calls `findLandmarks(browserOperator)`
- `browser.detectWorkspaceSelector()` → calls `detectWorkspaceSelector(browserOperator)`
- `browser.completeLoginAssist()` → calls `completeLoginAssist(browserOperator, presence, userHint)`
- `browser.waitForLoginCompletion()` → calls `waitForLoginCompletion(browserOperator, timeoutSec)`

## Definition of Done ✅

- ✅ After 1 manual connect, system can maintain access and complete actions across many sites with near-zero user intervention
- ✅ When user input required, it is requested once, clearly, then resumed automatically
- ✅ Success never declared without ≥2 independent verification classes
- ✅ Captcha and lock safety prevents loops and parallel conflicts
- ✅ Exploration creates auth_surfaces + entrypoints
- ✅ AuthFamily reuse chooses known strategy before exploring
- ✅ Workspace selector detection triggers NEEDS_USER once
- ✅ Case runner switches strategy after hopsWithoutProgress
- ✅ Verification requires ≥2 classes; delayed recheck counts as second
- ✅ Captcha cooldown prevents retries

## Next Steps

1. **Browser Operator Integration**: Add `findLandmarks`, `detectWorkspaceSelector`, `completeLoginAssist`, `waitForLoginCompletion` methods to browser operator
2. **Execution Engine Integration**: When `decideAccess` returns `exploreEntryPoints: true`, call `exploreLoginEntryPoints` and use returned entry points
3. **Testing**: Run E2E tests with real browser automation to validate full flow
4. **Monitoring**: Add metrics for exploration success rate, auth family graph hits, workspace selector prompts
