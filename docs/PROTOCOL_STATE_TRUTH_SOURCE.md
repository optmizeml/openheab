# Protocol State Truth Source

## Purpose

Prevent "minimal OperationalState" from becoming a loophole that fakes reality. All state returned to external parties must be provable or explicitly marked non-canonical (e.g. synthetic).

## TruthSource enum

- **settled** — From `settlement_records`; can be canonical when execution_event_id exists and finality >= firm.
- **derived** — From `derived_states` / state-engine; can be canonical under same conditions.
- **authoritative** — From `authoritative_states` + execution_events; can be canonical.
- **expected** — From `expected_states` (prediction); not canonical.
- **observed** — Observed from external system; not canonical.
- **synthetic** — In-memory only; **never canonical**. Used for transient/not_found/error responses.

## Canonical rules

- `canonical = true` **only** when:
  - `proof.execution_event_id` exists, and
  - `finality` is `firm` or `irreversible`, and
  - `truth_source` is one of `settled`, `derived`, `authoritative`.
- `synthetic` is **never** canonical.
- Illegal combinations (e.g. canonical=true with truth_source=synthetic) must not be produced; `buildOperationalState` throws internally if violated.

## Response helpers

- **buildSyntheticState** (in `lib/protocol/respond.ts`)  
  Builds an OperationalState for transient/not_found/error only.  
  Always: `truth_source='synthetic'`, `canonical=false`, `finality='soft'`, `reliance='advisory'`, `assumed=false`.  
  It cannot produce irreversible, must_rely, or native authority.

- **buildState** (deprecated)  
  Delegates to `buildSyntheticState`. Use `buildSyntheticState` for synthetic; use `buildOperationalState` (state-primitive) for DB-backed truth.

- **respondConflict / respondDegraded**  
  Use `buildSyntheticState` internally; responses are synthetic and non-canonical.

## EXTERNAL_PROTOCOL routes

- Routes that return **real truth** (from DB) should use:
  - `buildOperationalState` (state-primitive), or
  - State builders that set `truth_source` to `settled`/`derived`/`authoritative` and respect canonical rules.
- Use **synthetic** only for:
  - Transient error states (soft/advisory),
  - “not_found” responses as state primitives when appropriate.

## Protocol lint

- STRICT still requires OperationalState-only responses and `truth_source` on state.
- When an EXTERNAL_PROTOCOL route uses `buildSyntheticState` or `buildState`, the linter emits a **triage warning** (informational): “Synthetic state returned; verify this is correct.” It does not fail the build.

## Building derived truth from DB

- **buildOperationalStateFromDerived** (in `lib/standard/state-primitive.ts`) builds an OperationalState from a derived-state record (e.g. `getDerivedState` result). Sets `truth_source='derived'`; `canonical` is true only when `finality >= firm` and `proof.execution_event_id` is present.
- Use in routes that return real derived state (e.g. `state/query`) instead of `buildSyntheticState`.

## References

- `lib/standard/state-primitive.ts` — `TruthSource`, `isCanonicalAllowed`, `OperationalState.truth_source`, `buildOperationalState`, `buildOperationalStateFromDerived`.
- `lib/protocol/respond.ts` — `buildSyntheticState`, `buildState` (deprecated), `respondConflict`, `respondDegraded`.
- `tests/protocol/synthetic-state.test.ts` — Tests that synthetic never claims firm/irreversible/canonical/must_rely.
