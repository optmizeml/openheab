# Protocol Lint V2 Implementation Summary

## ✅ Completed

### Part A — Two-Tier Lint System
- ✅ Created `scripts/protocol-lint.ts` with STRICT and INTERNAL modes
- ✅ Route classification system (`lib/protocol/assert-route-classification.ts`)
- ✅ Classification inference from path patterns
- ✅ STRICT mode enforces EXTERNAL_PROTOCOL routes only
- ✅ INTERNAL mode reports auth/privacy issues without blocking

### Part B — Auto-Triage Tool
- ✅ Created `scripts/protocol-triage.ts`
- ✅ Detects auto-fixable patterns (`{success: true}`, decision objects)
- ✅ Generates `docs/PROTOCOL_TODO_BACKLOG.md`

### Part C — Source Enforcement
- ✅ Extended ESLint rules to prevent decision objects
- ✅ Route classification helper with ROUTE_CLASS declaration
- ✅ Default classification: EXTERNAL_PROTOCOL (safest)

### Part D — Route Classifications Added
- ✅ `/api/admin/kill-switch` → INTERNAL_UI
- ✅ `/api/analytics/stats` → INTERNAL_UI
- ✅ `/api/artifacts` → EVIDENCE_INFRA
- ✅ `/api/audio/process` → EVIDENCE_INFRA
- ✅ `/api/sidecar/status` → INTERNAL_CONTROL
- ✅ `/api/state/[subjectType]/[subjectFingerprint]` → EXTERNAL_PROTOCOL

### Part E — Tests & Docs
- ✅ `tests/protocol/lint-v2.test.ts`
- ✅ `tests/protocol/triage.test.ts`
- ✅ `docs/PROTOCOL_LINT_V2.md`

## Current Status

**STRICT violations**: ~268 routes need attention

**Remaining work**:
1. Add `ROUTE_CLASS` to remaining internal routes (admin, analytics, auth, billing, etc.)
2. For EXTERNAL_PROTOCOL routes: refactor to return OperationalState using `respond()` helper
3. Run `npm run protocol:triage` to generate prioritized backlog

## Usage

```bash
# STRICT mode (CI, blocks on EXTERNAL_PROTOCOL violations)
npm run protocol:lint

# INTERNAL mode (reports internal issues, doesn't block)
npm run protocol:lint:internal

# Generate backlog
npm run protocol:triage
```

## Migration Path

1. **Bulk classify internal routes**: Use patterns in `scripts/add-route-classifications.ts`
2. **Review backlog**: `docs/PROTOCOL_TODO_BACKLOG.md`
3. **Refactor external routes**: Convert to OperationalState using `respond()` helper
4. **Add ROUTE_CLASS**: Declare classification for ambiguous routes

## Key Principles

- **EXTERNAL_PROTOCOL** (default): MUST return OperationalState only
- **INTERNAL_UI**: Auth-protected, privacy-safe, may return non-OperationalState. Auth-required endpoints are INTERNAL_UI even if the URL path includes `/public`.
- **EVIDENCE_INFRA**: Public proof documents only (no secrets/PII), cacheable. Public endpoints that are not OperationalState MUST be EVIDENCE_INFRA.
- **INTERNAL_CONTROL**: Auth/device-token protected, no decision objects

**Important**: `PUBLIC` is not a valid classification. It was removed because it provided an easy bypass around EXTERNAL_PROTOCOL constraints. Public endpoints that are not OperationalState are `EVIDENCE_INFRA`. Auth-required endpoints are `INTERNAL_UI` even if the URL path includes `/public`.

No broad allowlists. Each route must declare its classification or default to strictest (EXTERNAL_PROTOCOL).
