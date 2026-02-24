# APN (Ambient Proof Nudge) Implementation Summary

## Files Changed/Added

### New Files
1. **`supabase/migrations/161_apn_ambient_proof_nudge.sql`**
   - Extends `counterparty_benefit_rollups` table with APN-specific columns
   - Adds indexes for efficient APN querying

2. **`lib/metrics/apn.ts`**
   - APN-specific metrics tracking module
   - Defines `ApnMetricName` types and `incrementApnMetric` helper

3. **`tests/mutual-passive/apn.test.ts`**
   - Comprehensive test suite for APN eligibility, validation, and compliance

4. **`docs/AMBIENT_PROOF_NUDGE.md`**
   - Complete documentation of APN feature, rules, and guarantees

### Modified Files
1. **`lib/mutual-passive/benefit-engine.ts`**
   - Extended `BenefitSummary` interface with APN fields
   - Added `computeApnEligibility`, `computeApnLine`, `sanitizeAndValidateApnLine` functions
   - Added `getApnForCounterparty` public function
   - Updated `computeCounterpartyBenefit` to calculate APN eligibility and line

2. **`lib/invariants/metrics.ts`**
   - Extended `MetricName` union type to include APN metric names

3. **`lib/proof-propagation/engine.ts`**
   - Extended `PublicationIntent` interface with `apnLine` and `benefitRollupId`
   - Updated `computePublicationPlan` to derive fingerprints and fetch APN data
   - Updated `enqueuePublications` to include APN data in delivery payload
   - Added APN metrics tracking (emission and suppression reasons)

4. **`lib/proof-propagation/adapters/registry.ts`**
   - Updated `JiraAdapter`, `ZendeskAdapter`, and `SlackAdapter` to append APN line as last line

5. **`app/verify/event/[executionEventId]/page.tsx`**
   - Added APN data fetching and conditional rendering block

6. **`lib/enrollment/pack-generation.ts`**
   - Extended `EnrollmentPack` interface with optional `section5`
   - Updated `generateEnrollmentPack` to include APN line in "Observed pattern" section

7. **`lib/mutual-passive/index.ts`**
   - Added export for `benefit-engine` module

---

## Idempotency Behavior with APN

### Key Design Decision
**APN does NOT affect idempotency key generation.** This ensures that APN appearance/disappearance over time does not create duplicate publications.

### How It Works

1. **Idempotency Key Generation** (`generateIdempotencyKey`):
   ```typescript
   // Located in lib/proof-propagation/engine.ts:382-393
   // Key is based ONLY on:
   // - organizationId
   // - systemName
   // - targetType
   // - targetFingerprint
   // - executionEventId
   // - publicationType
   // - templateKey
   // 
   // APN line is NOT included in the hash
   ```

2. **APN Inclusion in Payload**:
   - APN line is included in the `PublicationIntent` object (lines 40-41)
   - APN line is included in the delivery queue `payload.data` (line 300)
   - APN line is appended to the rendered body by adapters (presentation layer only)

3. **Idempotency Check**:
   - The `proof_publications` table uses `idempotency_key` as the conflict resolution key (line 277)
   - When a publication is retried, if `idempotency_key` already exists with `status='sent'`, the adapter returns `skipped_idempotent` (adapters/registry.ts:57-61)
   - Since APN is not part of the idempotency key, changes to APN eligibility do not affect whether a publication is considered a duplicate

4. **Deterministic APN**:
   - APN eligibility and line are computed deterministically from rollup data
   - If APN becomes eligible later (e.g., after more events accumulate), the same publication will not be re-sent because the idempotency key remains the same
   - If APN was included in the first publication and later becomes ineligible, the already-published message remains unchanged (no retroactive modification)

### Result
- ✅ **No duplicate publications**: APN changes do not trigger re-publication
- ✅ **Stable publications**: Once published, the message (with or without APN) remains unchanged
- ✅ **Best-effort APN**: If APN computation fails, publication still succeeds (line 229-232)

---

## Privacy Validation Coverage

### Multi-Layer Privacy Protection

1. **Fingerprint-Based Identification** (`lib/mutual-passive/fingerprint.ts`):
   - Uses `deriveCounterpartyFingerprint` which extracts domain-level identifiers only
   - No PII (emails, names, addresses) in fingerprints
   - Used in PPE to identify counterparties (line 184)

2. **APN Line Validation** (`lib/mutual-passive/benefit-engine.ts:472-515`):
   - **Banned Words Check**: Enforces non-marketing guarantee (lines 488-494)
   - **PII Pattern Detection**: Regex patterns for:
     - Credit card numbers: `/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/`
     - SSN: `/\b\d{3}-\d{2}-\d{4}\b/`
     - Email addresses: `/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/`
     - Currency symbols: `/\$\d+\.?\d*/`, `/\£\d+\.?\d*/`, `/\€\d+\.?\d*/`
     - Invoice/order numbers: `/\b(invoice|receipt|order|account)\s+#?\d{4,}\b/i`
     - Long digit sequences: `/\b\d{8,}\b/` (8+ digits)
   - **Length Check**: Max 180 characters (line 478)
   - **Sentence Structure**: Single sentence only (one period max at end) (lines 482-486)

3. **Payload Validation** (`lib/proof-propagation/engine.ts:19-26`):
   - Reuses `validateReceiptArtifactNoPII` from receipt artifact validation
   - Validates entire delivery payload before enqueueing (lines 306-312)
   - Throws error if PII detected, preventing publication

4. **APN Line Content Restrictions**:
   - **Allowed content only**:
     - Window days (e.g., "30 days")
     - "finalized outcomes"
     - "follow-up verification work"
     - Bounded integer count (clamped to [1, 999]) (line 454)
   - **Never includes**:
     - ExecutionOS branding
     - Product/platform names
     - Marketing language
     - Money amounts
     - Time estimates (beyond window days)
     - User identifiers
     - Merchant names
     - Ticket/invoice numbers

5. **Guardian Mode Gating**:
   - APN is suppressed if guardian mode is not `normal` (benefit-engine.ts:399-407)
   - Prevents APN display during system degradation/unsafe states

### Validation Flow
```
APN Line Generation
  ↓
computeApnLine() → sanitizeAndValidateApnLine()
  ↓ (if valid)
Included in PublicationIntent
  ↓
Payload built → validateNoPII() (reuses receipt artifact validator)
  ↓ (if valid)
Enqueued to delivery queue
  ↓
Adapter appends APN line to rendered body (presentation only)
```

### Test Coverage
- `tests/mutual-passive/apn.test.ts` includes tests for:
  - Banned words rejection
  - Currency symbol rejection
  - PII pattern detection
  - Privacy-safe fingerprint usage

---

## Manual Testing Guide

### End-to-End Test: APN in Jira Comment

**Prerequisites:**
1. A canonical, firm/irreversible execution event
2. At least 3 finalized events in the last 30 days for the counterparty pairing
3. Zero conflicts and zero counterfactual executions in the window
4. Guardian mode set to `normal`
5. A Jira publication rule configured for the execution event
6. A Jira target configured

**Steps:**

1. **Create Test Data** (if needed):
   ```sql
   -- Ensure guardian mode is normal
   UPDATE system_protocol_state SET mode = 'normal' WHERE id = 1;

   -- Verify you have at least 3 finalized events for a counterparty
   SELECT COUNT(*) FROM execution_events
   WHERE canonical = true
     AND finality_level IN ('firm', 'irreversible')
     AND organization_id = '<your-org-id>'
     AND created_at >= NOW() - INTERVAL '30 days';
   ```

2. **Trigger Publication**:
   - Create or update an execution event that matches your publication rule
   - Ensure the event is canonical and has finality `firm` or `irreversible`
   - The PPE will automatically compute publication plan when the event is finalized

3. **Check APN Eligibility**:
   ```sql
   -- Check rollup for APN eligibility
   SELECT 
     org_a_id,
     org_b_fingerprint,
     finalized_count,
     conflict_count,
     counterfactual_count,
     apn_eligible,
     apn_reason_code,
     apn_line
   FROM counterparty_benefit_rollups
   WHERE org_a_id = '<your-org-id>'
     AND window_days = 30
   ORDER BY computed_at DESC
   LIMIT 5;
   ```

4. **Verify Publication**:
   - Check `proof_publications` table:
     ```sql
     SELECT 
       idempotency_key,
       status,
       system_name,
       execution_event_id,
       created_at
     FROM proof_publications
     WHERE organization_id = '<your-org-id>'
       AND execution_event_id = '<your-event-id>'
     ORDER BY created_at DESC;
     ```

5. **Check Delivery Queue**:
   ```sql
   -- Check if payload includes APN line
   SELECT 
     payload->>'type' as type,
     payload->'data'->>'apn_line' as apn_line,
     payload->'data'->>'benefit_rollup_id' as rollup_id
   FROM delivery_queue
   WHERE payload->>'type' = 'executionos.proof.reference'
     AND payload->>'execution_event_id' = '<your-event-id>'
   ORDER BY created_at DESC
   LIMIT 1;
   ```

6. **Verify in Jira**:
   - Navigate to the Jira issue/ticket
   - Check the comment added by the adapter
   - The APN line should appear as the **last line** of the comment (if eligible)
   - Format: `"In the last 30 days, repeated finalized outcomes reduced follow-up verification work by approximately N checks."`

### Test APN Suppression Scenarios

1. **Guardian Mode Suppression**:
   ```sql
   UPDATE system_protocol_state SET mode = 'degraded';
   -- Trigger publication → APN should NOT appear
   ```

2. **Conflict Suppression**:
   - Create a conflict event in the window
   - Trigger publication → APN should NOT appear

3. **Insufficient Signal**:
   - Ensure fewer than 3 finalized events in window
   - Trigger publication → APN should NOT appear

4. **Non-Canonical Event**:
   - Create a non-canonical event
   - Trigger publication → APN should NOT appear (metrics should show `apn_suppressed_noncanonical`)

### Verify Metrics

```sql
-- Check APN metrics
SELECT 
  metric_name,
  COUNT(*) as count,
  MAX(created_at) as last_emitted
FROM protocol_metrics
WHERE metric_name LIKE 'apn%'
  AND organization_id = '<your-org-id>'
GROUP BY metric_name
ORDER BY last_emitted DESC;
```

### Verify Verification Page

1. Navigate to: `https://your-domain.com/verify/event/<execution-event-id>`
2. If APN is eligible, you should see a neutral text block with the APN line
3. The block should only appear if:
   - Event is canonical
   - Finality is firm or irreversible
   - Not a conflict event
   - APN is eligible for the counterparty

---

## Commands to Run Tests and Lint

### Type Checking
```bash
npm run typecheck
```

### Linting
```bash
npm run lint
```

### Build
```bash
npm run build
```

### Run APN-Specific Tests
```bash
# Run APN test suite
npm test -- tests/mutual-passive/apn.test.ts

# Or with vitest directly
npx vitest run tests/mutual-passive/apn.test.ts
```

### Run All Tests
```bash
# Run gate tests (critical path)
npm run test:gate

# Run CI core tests
npm run test:ci:core

# Run all tests
npm test
```

### Run Tests in Watch Mode
```bash
npm test -- --watch tests/mutual-passive/apn.test.ts
```

### Verify Migration
```bash
# Apply migration (if not already applied)
npm run migrate

# Or manually via Supabase CLI
supabase migration up
```

### Check Test Coverage (if configured)
```bash
npm test -- --coverage tests/mutual-passive/apn.test.ts
```

---

## Summary

✅ **APN Implementation Complete**

- **Schema**: Extended rollup table with APN columns and indexes
- **Engine**: APN eligibility computation, line generation, and validation
- **PPE Integration**: APN included in publication payloads (best-effort, non-blocking)
- **Adapters**: APN line appended as last line in Jira/Zendesk/Slack publications
- **Verification Page**: APN displayed conditionally when eligible
- **Enrollment Pack**: APN included in "Observed pattern" section
- **Metrics**: APN emission and suppression tracking
- **Tests**: Comprehensive test coverage for eligibility, validation, and compliance
- **Documentation**: Complete feature documentation

**Key Guarantees Maintained:**
- ✅ No truth modification (presentation-only)
- ✅ Privacy-safe (no PII, domain fingerprints only)
- ✅ Non-marketing (banned words enforced)
- ✅ Conservative eligibility (strict thresholds)
- ✅ Deterministic output (stable, testable)
- ✅ Idempotency preserved (APN does not affect publication deduplication)
