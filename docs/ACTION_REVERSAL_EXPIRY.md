# Action Reversal Expiry Rules

## Overview
Canonical source of truth for undo/rollback expiration rules. Ensures consistent expiration checking across all reversal operations.

## Default TTL
- **Default undo window**: 10 minutes for irreversible/external actions
- This is a safe default that balances user convenience with system safety
- Can be overridden per-action via metadata when recording the undoable action

## Expiry Check Logic

The `isUndoExpired()` function in `lib/executeos/action-reversal/expiry.ts` implements the canonical rule:

1. **Missing timestamp**: If `expires_at` is null/undefined, treat as expired (safe default)
2. **Invalid timestamp**: If `expires_at` is not a valid date, treat as expired
3. **UTC-safe comparison**: Uses `Date.getTime()` for millisecond-precision comparison
4. **Expired check**: `expiryMs < nowMs` → expired = true

## Usage in Production Code

All undo operations should use the canonical helper:

```typescript
import { isUndoExpired } from './action-reversal/expiry'

const expiryCheck = isUndoExpired(undoable.expires_at)
if (expiryCheck.expired) {
  return { 
    success: false, 
    message: expiryCheck.reason || 'I can\'t undo that anymore because it\'s past the safe undo window.',
    code: 'UNDO_EXPIRED',
  }
}
```

## Error Response Format

When an action is expired, return:
- `success: false`
- `code: 'UNDO_EXPIRED'`
- `message`: User-friendly message explaining why undo is not available
- Debug fields (optional, not user-facing): `actionAgeMinutes`, `undoWindowMinutes`

## Safety Rules

1. **Fail-safe default**: Missing/invalid timestamps → expired (prevents accidental undos)
2. **UTC-safe**: Always use `Date.getTime()` for comparisons, never string comparisons
3. **Early return**: Check expiry before executing any undo logic (fail fast)
4. **No side effects**: If expired, return error without modifying any data

## Testing

Tests should verify:
- Actions expired by > TTL fail with `UNDO_EXPIRED`
- Actions within TTL succeed
- Missing timestamps fail safely
- Invalid timestamps fail safely
