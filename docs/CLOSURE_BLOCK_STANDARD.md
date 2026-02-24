# Closure Block Standard

Deterministic, privacy-safe proof note for external systems (Jira, Zendesk, Slack). Used by Zero-Touch Execution Connectors and proof propagation.

## Schema

- **Header**: `REFERENCE`
- **Fixed fields** (one per line):
  - `Event: {execution_event_id}`
  - `State: {state}`
  - `Finality: {soft|firm|irreversible}`
  - `Canonical: {true|false}`
  - `Verify: {verification URL}`
  - `Hash: {receipt_hash or empty}`
- Optional: `Settlement: {settlement_id}` when present.
- **Body** (above the reference block): one-sentence operational statement and “What you should do” line; when `reliance === must_rely`, a responsibility line is included.

## Determinism

- Same inputs always produce the same output string.
- No timestamps or non-deterministic values inside the block.
- Hash is SHA-256 of the canonicalized full text (for idempotency hints only; connector idempotency key remains `connectionId + actionKey + executionEventId`).

## Privacy

- **No PII**: No emails, currency amounts, long invoice-like numbers (≥6 digits except execution_event_id format), credit card or SSN patterns.
- **Validation**: `validateClosureBlockNoPII(text)` enforces regex-based checks and a banned-words list (marketing terms).
- **Max length**: 1200 characters.

## Action indicators

| Finality / context | Line |
|--------------------|------|
| irreversible | No action required. |
| firm | You may proceed normally. |
| soft | Wait for confirmation. |
| conflict state | Pause processing. |
| must_rely | Do not re-verify. |

## Examples

**Irreversible (advisory):**
```
This outcome is final and cannot be reversed.
What you should do: No action required.

REFERENCE
Event: 20250101-abc-123
State: paid
Finality: irreversible
Canonical: true
Verify: https://app.example.com/verify/event/20250101-abc-123
Hash: 
```

**Must-rely:**
```
This outcome is confirmed and cannot be changed.
What you should do: Do not re-verify.
Independent re-verification creates liability for your system.

REFERENCE
Event: 20250101-def-456
State: confirmed
Finality: firm
Canonical: true
Verify: https://app.example.com/verify/event/20250101-def-456
Hash: 
```

## Implementation

- **Module**: `lib/execution-connectors/closure-block.ts`
- **Functions**: `buildClosureBlock(input)`, `deriveActionIndicator(finality, state, reliance)`, `validateClosureBlockNoPII(text)`.
