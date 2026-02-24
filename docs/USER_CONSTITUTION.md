# PHASE 5 — USER CONSTITUTION (HARD RULES THAT OVERRIDE EVERYTHING)

## Overview

Phase 5 implements a production-grade User Constitution system that allows users to define hard rules that override all system behavior. These rules are enforced at every layer: router, planner, capability runner, and local operator.

**Key Principle**: Rules override everything — planners, operators, inference.

## Features

### Rule Types

**Execution Rules**:
- Control what actions can be executed
- Example: "Never send emails without approval"
- Example: "Never outreach in my name"

**Content Rules**:
- Control content generation
- Example: "Never mention pricing"
- Example: "Always keep tone direct"

**Tone Rules**:
- Control tone and style
- Example: "Always keep tone direct"
- Example: "Never sound salesy"

**Safety Rules**:
- Control safety-related behavior
- Example: "Never execute without confirmation"
- Example: "Always check for high-risk actions"

### Enforcement Layers

**Router Enforcement**:
- Checks router output before routing decision
- Downgrades to THINK mode if rule violated
- Requires clarification if needed

**Planner Enforcement**:
- Checks execution plan before execution
- Rejects plan if rules violated
- Requires approval for plan steps

**Capability Runner Enforcement**:
- Checks capability execution before running
- Blocks execution if rule violated
- Requires approval for actions

**Local Operator Enforcement**:
- Checks local operator actions before execution
- Cancels action if rule violated
- Requires approval for browser actions

### Violation Handling

**Detection**:
- Automatic detection at each enforcement layer
- Pattern matching for rule violations
- Context-aware violation detection

**Rollback**:
- Automatic rollback for critical violations
- Router: Downgrade to THINK mode
- Planner: Reject plan
- Capability: Block execution
- Local Operator: Cancel action

**Apology**:
- Automatic apology message generation
- Acknowledges violation
- Explains what was fixed

**Fix Confirmation**:
- LLM-generated fix confirmation
- Explains what was corrected
- Confirms fix completion

## Implementation

### File: `lib/executeos/user-constitution-prod.ts`

**Key Functions**:
- `checkRouterAgainstRules()`: Check router output
- `checkPlannerAgainstRules()`: Check execution plan
- `checkCapabilityAgainstRules()`: Check capability execution
- `checkLocalOperatorAgainstRules()`: Check local operator action
- `handleViolation()`: Handle violation with rollback, apology, fix confirmation
- `parseRuleFromText()`: Parse rule from natural language

### Router Integration

**File**: `lib/executeos/router.ts`

**Integration**:
```typescript
// PHASE 5: Check router against user rules (CRITICAL - rules override everything)
if (userId) {
  const ruleCheck = await checkRouterAgainstRules(userId, routerOutput, intentText)
  if (!ruleCheck.passed && ruleCheck.shouldRollback) {
    // Downgrade to THINK mode if rule violated
    routerOutput.mode = 'THINK'
    routerOutput.requiresClarification = true
    routerOutput.clarificationQuestion = ruleCheck.apologyMessage || 'Your rules require clarification before proceeding.'
  }
}
```

### Planner Integration

**File**: `lib/executeos/planner.ts`

**Integration**:
```typescript
// PHASE 5: Check planner against user rules (CRITICAL - rules override everything)
if (userId && routerOutput) {
  const ruleCheck = await checkPlannerAgainstRules(userId, plan, routerOutput)
  if (!ruleCheck.passed && ruleCheck.shouldRollback) {
    // Plan violates user rules - reject plan
    throw new Error(`Plan violates user rule: ${ruleCheck.violations[0]?.ruleText || 'Unknown rule'}`)
  }
}
```

### Capability Runner Integration

**File**: `lib/executeos/capability-registry.ts`

**Integration**:
```typescript
// PHASE 5: Check capability against user rules (CRITICAL - rules override everything)
if (this.context.userId) {
  const ruleCheck = await checkCapabilityAgainstRules(
    this.context.userId,
    capabilityId,
    input,
    routerOutput
  )
  
  if (!ruleCheck.passed && ruleCheck.shouldRollback) {
    // Handle violation with rollback and apology
    const violation = ruleCheck.violations[0]
    const handling = await handleViolation(this.context.userId, violation, {
      capabilityId,
      action: input,
      routerOutput,
    })
    
    return {
      success: false,
      blocked: true,
      error: handling.apologyMessage,
    }
  }
}
```

### Local Operator Integration

**File**: `lib/executeos/local-operator.ts`

**Integration**:
```typescript
// PHASE 5: Check local operator action against user rules (CRITICAL - rules override everything)
const ruleCheck = await checkLocalOperatorAgainstRules(userId, action, routerOutput)
if (!ruleCheck.passed && ruleCheck.shouldRollback) {
  // Handle violation with rollback and apology
  const violation = ruleCheck.violations[0]
  const handling = await handleViolation(userId, violation, {
    action,
    routerOutput,
  })
  
  return {
    success: false,
    error: handling.apologyMessage,
    requiresApproval: true,
    approvalMessage: handling.apologyMessage + (handling.fixConfirmation ? ` ${handling.fixConfirmation}` : ''),
  }
}
```

## Usage Examples

### Create Rule

```typescript
import { createUserRule } from './user-constitution'

const rule = await createUserRule(
  userId,
  'Never send emails without approval',
  'execution',
  'critical'
)
```

### Check Router

```typescript
import { checkRouterAgainstRules } from './user-constitution-prod'

const result = await checkRouterAgainstRules(userId, routerOutput, message)
if (!result.passed) {
  // Handle violation
  console.log(result.apologyMessage)
}
```

### Handle Violation

```typescript
import { handleViolation } from './user-constitution-prod'

const handling = await handleViolation(userId, violation, {
  routerOutput,
  plan,
  capabilityId,
  action,
})

console.log(handling.apologyMessage)
console.log(handling.fixConfirmation)
```

## Database Schema

### `user_rules` (Existing)
- Stores user-defined rules
- Categories: execution, content, tone, safety, other
- Priorities: critical, high, medium, low

### `user_rule_violations` (New)
- Stores violation records
- Tracks rollback actions
- Stores apology messages and fix confirmations

## Testing

### Test Suite: `tests/user-constitution-prod.test.ts`

**Coverage**:
- ✅ Router rule enforcement
- ✅ Planner rule enforcement
- ✅ Capability runner rule enforcement
- ✅ Local operator rule enforcement
- ✅ Violation handling (rollback, apology, fix confirmation)
- ✅ Rule parsing

**Run Tests**:
```bash
npm test tests/user-constitution-prod.test.ts
```

## Status

✅ **COMPLETE** - All requirements met:
- ✅ User-defined hard rules
- ✅ Enforcement in router, planner, capability runner, local operator
- ✅ Violation detection with rollback, apology, fix confirmation
- ✅ Comprehensive tests
- ✅ Documentation complete

---

*Last Updated: Phase 5 Implementation*
*Version: 5.0*
