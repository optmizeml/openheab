# Operator Wrappers

## Overview

Operator wrappers around capability packs that:
- Choose the right pack
- Apply inference + memory
- Produce outcome contract + proof summary + next actions

## Operators Implemented

### 1. Sales Operator

**File**: `lib/executeos/operators/sales-operator.ts`

**Packs Used**:
- Sales Script Pack (for script generation)
- Outreach Pack (for sequence planning)

**Inference Fields**:
- `channels` (for outreach)
- `target_audience`
- `tone`
- `offer` (for scripts)
- `objections` (for scripts)

**Output**:
- Pack output (script or outreach plan)
- Outcome contract
- Proof summary
- Next actions
- Inferred fields

### 2. Admin Operator

**File**: `lib/executeos/operators/admin-operator.ts`

**Packs Used**:
- Admin Pack

**Inference Fields**:
- `meeting_type`
- `participants`
- `urgency`

**Output**:
- Pack output (agenda, follow-up email, action items)
- Outcome contract
- Proof summary
- Next actions
- Inferred fields

### 3. Content Operator

**File**: `lib/executeos/operators/content-operator.ts`

**Packs Used**:
- Content Pack

**Inference Fields**:
- `platforms`
- `niche`
- `tone`
- `format`

**Output**:
- Pack output (hooks, scripts, schedule, repurposing)
- Outcome contract
- Proof summary
- Next actions
- Inferred fields

## Operator Pattern

Each operator:
1. **Determines inference** for required fields
2. **Generates pack output** using inferred values
3. **Generates outcome contract** via CRE
4. **Generates proof summary**
5. **Extracts next actions** from proof summary

## Integration

Operators can be called directly or integrated into conversation handler for domain-specific tasks.

**Example**:
```typescript
const result = await executeSalesOperator(
  'write me a sales script for TJR',
  routerOutput,
  userId,
  availableMemory
)
```

## Benefits

- **Consistency**: Same pattern across all operators
- **Inference**: Reduces clarification needs
- **Memory**: Uses available context
- **Completeness**: Always produces outcome contract + proof

---

**Status**: ✅ 3 Operators Implemented
