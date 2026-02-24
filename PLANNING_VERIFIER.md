# Planning Verifier - Capability-Contract Planning

## Overview

The Plan Verifier ensures that execution plans are:
- **Contract-driven**: Only uses registered capabilities from the capability registry
- **Deterministic**: Required inputs exist or are requested via clarifier
- **Safe**: Risk gating flags are correct
- **Idempotent**: Idempotency keys are defined for real actions

## Verification Checks

### 1. Capability Validation
- Every step's `requiredCapabilities` must exist in the capability registry
- Unknown capabilities are flagged as errors

### 2. Risk Level Matching
- Step risk level must match or exceed capability risk level
- Warnings if step risk is lower than capability risk

### 3. Idempotency Check
- Steps with `execute` or `assisted_execute` mode must have idempotency keys
- Prevents duplicate execution

### 4. Integration Requirements
- Capability integration requirements must match step's `requiredIntegrations`
- Warnings if mismatched

### 5. Input Schema Validation
- Every capability must define an input schema
- Basic validation that schema exists (full validation happens at runtime)

### 6. Dependency Validation
- All step dependencies must exist in the plan
- Circular dependencies are detected and flagged

### 7. Domain-Specific Missing Inputs
- Detects missing critical inputs based on domain:
  - **Sales/client_acquisition**: target_audience, offer_details
  - **Admin**: time_window
  - **Recruiting**: job_criteria

### 8. Router Output Alignment
- Plan execution mode must match router output mode
- If router says THINK/PREPARE, plan cannot have real execution steps

## Verification Result

```typescript
interface PlanVerificationResult {
  valid: boolean
  errors: string[]
  warnings: string[]
  missingInputs: string[]
  suggestions: string[]
}
```

## Integration

Plan verification is called automatically in `generateCustomGoalPlan()` after plan generation:

```typescript
const verification = await verifyPlan(plan, routerOutput, userId)
```

If verification fails:
- Errors are logged
- Error step is added to plan (if critical errors)
- Plan metadata includes verification results

## Example

**Input Plan**:
```json
{
  "steps": [
    {
      "id": "1",
      "description": "Send email to leads",
      "requiredCapabilities": ["email.send"],
      "executionMode": "execute"
    }
  ]
}
```

**Verification**:
- ✅ Capability `email.send` exists in registry
- ✅ Risk level matches (medium)
- ✅ Idempotency key function exists
- ⚠️ Missing input: target_audience (domain: client_acquisition)
- ✅ Router output mode is EXECUTE (allows execution)

**Result**: Valid with warnings and missing inputs

---

**Status**: ✅ Implemented
