# Test Tiering Policy

This document defines the test tiering system for ExecuteOS, ensuring CI stays fast and green while maintaining comprehensive coverage.

## Tiers

### Tier 0: Ship Gate (`test:gate`)
**Purpose:** Fast, deterministic, low-memory checks that run before every deploy.

**Includes:**
- 12 critical TRUST + contract + boundary files
- Runs serially (one file per process) to avoid OOM
- Must pass in <30s on low-memory machines

**When it runs:** Every deploy, every PR

---

### Tier 1: CI Core (`test:ci:core`)
**Purpose:** MUST be green for deploy. Protects TRUST laws and critical correctness.

**Includes:**
- TRUST invariants (content≠execution, approvals, stop-all, email guarantee)
- Execution governor + permission gating
- Contract tests for API routes
- Server/client boundary tests
- Critical mocks (supabase chain, openai mock correctness)
- Connector health unit tests (deterministic only)
- Regression tests for known incidents

**Excludes:**
- Large certification suites
- Model-dependent tests (real API calls)
- Heavy eval harnesses
- Research/hallucination tests

**When it runs:** Every PR, every deploy (blocking)

**Determinism rules:**
- All tests MUST be deterministic (same input → same output)
- No real API calls (use mocks)
- No time-dependent flakiness
- No random data generation without seeds

---

### Tier 2: CI Extended (`test:ci:extended`)
**Purpose:** Comprehensive correctness checks that are too slow/heavy for every PR.

**Includes:**
- Large certification suites
- 1000-prompt eval harness
- Swarm eval datasets
- Research hallucination harness
- Heavy, long, or model-dependent tests that are still deterministic

**When it runs:** Nightly OR separate workflow (non-blocking for deploy)

**Determinism rules:**
- Should be deterministic (mocked APIs)
- May be slow (minutes to hours)
- May test complex scenarios

---

### Tier 3: Nightly (`test:nightly`)
**Purpose:** Model-dependent or expensive tests that require real API calls.

**Includes:**
- Tests that call OpenAI/Anthropic/Google APIs
- Long-run reliability tests
- Load or soak tests
- Research experiments

**When it runs:** Nightly only (non-blocking)

**Determinism rules:**
- May be non-deterministic (real API calls)
- May require API keys
- May be flaky due to external services

---

## Promotion Rules

### Promoting a test from Tier 2 → Tier 1 (Extended → Core)
**Requirements:**
1. Test is deterministic (mocked APIs, seeded randomness)
2. Test runs in <5s
3. Test protects TRUST laws or critical correctness
4. Test has been stable in Tier 2 for 1+ week

**Process:**
1. Add test file to `scripts/run-ci-core.ts`
2. Verify it passes consistently
3. Update this doc

### Promoting a test from Tier 3 → Tier 2 (Nightly → Extended)
**Requirements:**
1. Test no longer requires real API calls (uses mocks)
2. Test is deterministic
3. Test is stable

**Process:**
1. Convert test to use mocks
2. Add test file to `scripts/run-ci-extended.ts`
3. Remove from `scripts/run-nightly.ts`
4. Update this doc

### Demoting a test (Core → Extended or Extended → Nightly)
**When:**
- Test becomes flaky
- Test becomes too slow
- Test starts requiring real API calls
- Test is not critical for deploy safety

**Process:**
1. Move test file to appropriate tier script
2. Document reason in commit message
3. Update this doc

---

## Adding New Tests

**Decision tree:**
1. Does it protect TRUST laws or critical correctness? → Tier 1 (Core)
2. Is it deterministic and <5s? → Tier 1 (Core)
3. Is it deterministic but slow/heavy? → Tier 2 (Extended)
4. Does it require real API calls? → Tier 3 (Nightly)

**Default:** When in doubt, start in Tier 2 (Extended) and promote to Tier 1 if it proves stable and fast.

---

## CI Workflow Behavior

- **`ci-gating.yml`:** Runs Tier 0 (gate) + Tier 1 (core) + E2E smoke. MUST pass for deploy.
- **`ci-nightly.yml`:** Runs Tier 2 (extended) + Tier 3 (nightly). Non-blocking.
- **`ci.yml`:** Full suite (all tiers) for comprehensive checks. Non-blocking for deploy.

---

## Enforcement

- Deploy is blocked unless Tier 0 + Tier 1 pass
- Tier 2/3 failures are tracked but don't block deploy
- Nightly failures are reported but don't block deploy

---

## Rationale

**Why tiering?**
- Keeps CI fast (<5min for core)
- Ensures deploy safety (TRUST laws always checked)
- Allows comprehensive coverage (extended/nightly)
- Prevents "skip E2E" hacks (proper separation)

**Why not skip tests?**
- Skipping tests hides problems
- Tiering makes tradeoffs explicit
- Promotes tests when they're ready
- Demotes tests when they're problematic
