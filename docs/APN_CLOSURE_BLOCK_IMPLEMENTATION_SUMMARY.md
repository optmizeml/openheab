# APN Closure Block Implementation Summary — APN v1.1

## Files Changed/Added

### New Files
1. **`lib/proof-propagation/render-closure-block.ts`**
   - `renderClosureBlock()` — Renders deterministic closure block format
   - `sanitizeClosureBlock()` — Validates privacy, banned words, length, line count
   - `ClosureBlockInput` interface — Input type for closure block rendering

2. **`app/verify/event/[executionEventId]/copy-closure-block-button.tsx`**
   - Client component for copying closure block to clipboard
   - Handles clipboard errors gracefully

3. **`tests/proof-propagation/closure-block.test.ts`**
   - Tests for closure block rendering and sanitization
   - Covers banned words, PII patterns, length limits, determinism

4. **`tests/proof-propagation/adapters-closure.test.ts`**
   - Tests for adapter integration (Jira/Zendesk/Slack)
   - Verifies closure block is used when present
   - Verifies no duplicate verify URLs
   - Verifies fallback to legacy format when absent

5. **`tests/verify/closure-copy.test.tsx`**
   - Tests for copy button component
   - Tests clipboard integration

6. **`docs/APN_CLOSURE_BLOCK.md`**
   - Complete documentation of closure block feature

### Modified Files
1. **`lib/proof-propagation/engine.ts`**
   - Extended `PublicationIntent` interface with `closureBlock?: string`
   - Added closure block computation in `computePublicationPlan()`:
     - Only computes when canonical + firm/irreversible + guardian normal
     - Uses `renderOperationalStatement()` and `deriveCounterpartyAction()` for statement/action
     - Retrieves receipt hash from evidence ledger
     - Builds absolute verify URL
     - Calls `renderClosureBlock()` with all inputs
   - Extended payload `data` to include `closure_block`
   - Best-effort: failures don't block publication

2. **`lib/proof-propagation/adapters/registry.ts`**
   - **JiraAdapter**: Uses `closure_block` when present, otherwise falls back to legacy format
   - **ZendeskAdapter**: Uses `closure_block` when present, otherwise falls back to legacy format
   - **SlackAdapter**: Uses `closure_block` when present, otherwise falls back to legacy format
   - All adapters: Verify URL is included in closure block, so no duplication

3. **`app/verify/event/[executionEventId]/page.tsx`**
   - Added closure block computation (same logic as PPE)
   - Added guardian mode check
   - Added conditional rendering of "Copy Closure Block" button:
     - Only shown when canonical + firm/irreversible + not conflict + guardian not halted
   - Imported `CopyClosureBlockButton` component

---

## Idempotency Behavior

### Key Design Decision
**Closure block does NOT affect idempotency key generation.** This ensures that closure block appearance/disappearance over time does not create duplicate publications.

### How It Works

1. **Idempotency Key Generation** (`generateIdempotencyKey` in `engine.ts`):
   ```typescript
   // Key is based ONLY on:
   // - organizationId
   // - systemName
   // - targetType
   // - targetFingerprint
   // - executionEventId
   // - publicationType
   // - templateKey
   // 
   // Closure block is NOT included in the hash
   ```

2. **Closure Block Inclusion**:
   - Closure block is included in `PublicationIntent.closureBlock`
   - Closure block is included in delivery queue `payload.data.closure_block`
   - Closure block is used by adapters when present (replaces legacy format)

3. **Idempotency Check**:
   - The `proof_publications` table uses `idempotency_key` as conflict resolution
   - When a publication is retried, if `idempotency_key` already exists with `status='sent'`, adapter returns `skipped_idempotent`
   - Since closure block is not part of idempotency key, changes to closure block eligibility do not affect whether a publication is considered a duplicate

### Result
- ✅ **No duplicate publications**: Closure block changes do not trigger re-publication
- ✅ **Stable publications**: Once published, the message (with or without closure block) remains unchanged
- ✅ **Best-effort closure block**: If closure block computation fails, publication still succeeds

---

## Privacy Validation Coverage

### Multi-Layer Privacy Protection

1. **Banned Words Check** (`render-closure-block.ts:16-30`):
   - Enforces non-marketing guarantee
   - Rejects: "ExecutionOS", "platform", "product", "integrate", "integration", "dashboard", "feature", "pricing", "trial", "demo", "sign up", "signup", "book", "call", "sales", "customer", "upgrade"

2. **PII Pattern Detection** (`render-closure-block.ts:95-107`):
   - Credit card numbers: `/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/`
   - SSN: `/\b\d{3}-\d{2}-\d{4}\b/`
   - Email addresses: `/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/`
   - Currency symbols: `/\$\d+\.?\d*/`, `/\£\d+\.?\d*/`, `/\€\d+\.?\d*/`
   - Invoice/order numbers: `/\b(invoice|receipt|order|account)\s+#?\d{4,}\b/i`
   - Long digit sequences: `/\b\d{8,}\b/` (8+ digits)

3. **Receipt Artifact Validator** (`render-closure-block.ts:109-113`):
   - Reuses `validateReceiptArtifactNoPII` for additional checks
   - Validates entire closure block text

4. **Length and Line Count** (`render-closure-block.ts:60-66`):
   - Max 500 characters
   - Max 7 lines

5. **Content Restrictions**:
   - **Allowed content only**:
     - Statement (from operational proof renderer)
     - Action indicator (from operational proof renderer)
     - Execution event ID
     - Verify URL (absolute)
     - Receipt hash (hash only, never full receipt JSON)
     - APN line (if eligible)
   - **Never includes**: PII, marketing language, amounts, merchant names, ticket IDs

### Validation Flow
```
Closure Block Generation
  ↓
renderClosureBlock() → sanitizeClosureBlock()
  ↓ (if valid)
Included in PublicationIntent
  ↓
Payload built → validateNoPII() (reuses receipt artifact validator)
  ↓ (if valid)
Enqueued to delivery queue
  ↓
Adapter uses closure_block (presentation only)
```

### Test Coverage
- `tests/proof-propagation/closure-block.test.ts` includes tests for:
  - Banned words rejection
  - PII pattern detection (email, credit card, SSN, currency)
  - Length and line count limits
  - Determinism
  - Must-rely extra line inclusion

---

## Manual Testing Guide

### End-to-End Test: Closure Block in Jira Comment

**Prerequisites:**
1. A canonical, firm/irreversible execution event
2. Guardian mode set to `normal`
3. Evidence ledger entry with `record_hash` (for receipt hash)
4. A Jira publication rule configured for the execution event
5. A Jira target configured

**Steps:**

1. **Create Test Data** (if needed):
   ```sql
   -- Ensure guardian mode is normal
   UPDATE system_protocol_state SET mode = 'normal' WHERE id = 1;

   -- Verify you have an evidence ledger entry with record_hash
   SELECT record_hash FROM evidence_ledger
   WHERE reference_id = '<your-event-id>'
     AND organization_id = '<your-org-id>'
   LIMIT 1;
   ```

2. **Trigger Publication**:
   - Create or update an execution event that matches your publication rule
   - Ensure the event is canonical and has finality `firm` or `irreversible`
   - The PPE will automatically compute publication plan when the event is finalized

3. **Check Closure Block Computation**:
   ```sql
   -- Check delivery queue for closure_block
   SELECT 
     payload->>'type' as type,
     payload->'data'->>'closure_block' as closure_block,
     payload->'data'->>'apn_line' as apn_line
   FROM delivery_queue
   WHERE payload->>'type' = 'executionos.proof.reference'
     AND payload->>'execution_event_id = '<your-event-id>'
   ORDER BY created_at DESC
   LIMIT 1;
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

5. **Verify in Jira**:
   - Navigate to the Jira issue/ticket
   - Check the comment added by the adapter
   - The closure block should appear as a structured block with:
     - "CLOSURE" header
     - Statement
     - "What you should do:" line
     - "Reference: Event {id}" line
     - "Verify: {url}" line
     - "Receipt hash: {hash}" line (if available)
     - APN line (if eligible)
   - Verify URL should appear **only once** (inside closure block)

### Test Closure Block Suppression Scenarios

1. **Guardian Mode Suppression**:
   ```sql
   UPDATE system_protocol_state SET mode = 'degraded';
   -- Trigger publication → Closure block should NOT be computed
   ```

2. **Non-Canonical Event**:
   - Create a non-canonical event
   - Trigger publication → Closure block should NOT be computed

3. **Soft Finality**:
   - Create an event with finality `soft`
   - Trigger publication → Closure block should NOT be computed

### Verify Verification Page

1. Navigate to: `https://your-domain.com/verify/event/<execution-event-id>`
2. If closure block is eligible, you should see a "Copy Closure Block" button
3. Click the button → Closure block should be copied to clipboard
4. Paste and verify format matches expected structure
5. Button should only appear if:
   - Event is canonical
   - Finality is firm or irreversible
   - Not a conflict event
   - Guardian mode is not halted

### Test Copy Button Suppression

1. **Guardian Halted**:
   ```sql
   UPDATE system_protocol_state SET mode = 'halted';
   -- Refresh verification page → Copy button should NOT appear
   ```

2. **Conflict Event**:
   - Navigate to verification page for a conflict event
   - Copy button should NOT appear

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

### Run Closure Block Tests
```bash
# Run closure block renderer tests
npm test -- tests/proof-propagation/closure-block.test.ts

# Run adapter integration tests
npm test -- tests/proof-propagation/adapters-closure.test.ts

# Run verification page copy button tests
npm test -- tests/verify/closure-copy.test.tsx

# Or run all closure-related tests
npm test -- closure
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
npm test -- --watch tests/proof-propagation/closure-block.test.ts
```

---

## Summary

✅ **APN Closure Block Implementation Complete**

- **Renderer**: `renderClosureBlock()` and `sanitizeClosureBlock()` with full validation
- **PPE Integration**: Closure block computed in `computePublicationPlan()` (best-effort)
- **Adapters**: Jira/Zendesk/Slack use closure block when present, fall back to legacy format
- **Verification Page**: Copy button appears conditionally, copies closure block to clipboard
- **Tests**: Comprehensive test coverage for renderer, adapters, and verification page
- **Documentation**: Complete feature documentation

**Key Guarantees Maintained:**
- ✅ No truth modification (presentation-only)
- ✅ Privacy-safe (no PII, banned words enforced)
- ✅ Non-marketing (neutral operational language)
- ✅ Idempotency preserved (closure block not in idempotency key)
- ✅ Deterministic output (stable, testable)
- ✅ Guardian-aware suppression
- ✅ Best-effort (does not fail publications)
