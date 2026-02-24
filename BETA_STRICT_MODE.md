# Beta Strict Mode

## Overview

Global "beta strict mode" flag for enhanced safety during closed beta.

## Implementation

**Environment Variable**: `BETA_STRICT=1`

**File**: `lib/executeos/beta-strict.ts`

## Behavior When Enabled

### 1. EXECUTE Confidence Threshold
- **Normal**: 0.90
- **Beta Strict**: 0.95
- **Impact**: Requires higher confidence before allowing EXECUTE mode

### 2. Confirmation Chips
- **Normal**: Approval required for high-risk actions
- **Beta Strict**: Confirmation chip required for ANY external action
- **Impact**: Extra confirmation step for all execution

### 3. Max Actions/Day
- **Normal**: User-configurable
- **Beta Strict**: Reduced by 50% for new users
- **Impact**: Lower volume limits for safety

### 4. Demo Mode
- **Unchanged**: Demo mode unaffected by beta strict mode
- **Reason**: Demo should remain accessible

## Code Implementation

```typescript
export function isBetaStrictMode(): boolean {
  return process.env.BETA_STRICT === '1'
}

export function getExecuteConfidenceThreshold(): number {
  return isBetaStrictMode() ? 0.95 : 0.90
}

export function requiresConfirmationChip(action: string): boolean {
  if (!isBetaStrictMode()) {
    return false // Use normal approval rules
  }
  // In beta strict, require confirmation for any external action
  return isExternalAction(action)
}

export function getMaxActionsPerDay(userId: string, isNewUser: boolean): number {
  const base = getUserMaxActions(userId)
  if (isBetaStrictMode() && isNewUser) {
    return Math.floor(base * 0.5) // 50% reduction
  }
  return base
}
```

## Integration Points

1. **Router**: Uses `getExecuteConfidenceThreshold()` for EXECUTE mode
2. **Approval System**: Uses `requiresConfirmationChip()` for confirmation
3. **Rate Limiting**: Uses `getMaxActionsPerDay()` for volume limits

## Testing

- Verify beta strict mode can be toggled via env var
- Verify demo mode unaffected
- Verify new users get reduced limits
- Verify confirmation chips appear for all external actions

---

**Status**: ✅ Implemented
