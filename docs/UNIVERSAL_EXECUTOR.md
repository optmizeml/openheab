# Universal Executor - "Do Everything" Execution Ladder

## Overview

The Universal Executor ensures **EVERY request has a completion path**. No dead ends. Always finds a way to complete the task.

## Execution Ladder

1. **Native** (API connector) - Fastest, most reliable
2. **Browser** (authenticated session) - Universal fallback
3. **Assisted** (user performs steps) - Checklists + copy packets
4. **Delegated** (webhooks/API spec) - External automation
5. **Cognitive** (answer + deliverables) - Always available

## Pipeline

### 1. Understand
Parse objective, constraints, accounts involved, required inputs:
- Extract recipients (emails, names)
- Extract URLs
- Extract dates/times
- Detect risk factors (payments, irreversible actions)

### 2. Decide
Choose best execution path using Action Resolver:
- Try native connector first
- Fall back to browser operator
- Fall back to assisted mode
- Fall back to delegated mode
- Last resort: cognitive mode

### 3. Plan
Create execution plan with:
- Step-by-step actions
- Risk assessment per step
- Approval requirements
- Estimated duration

### 4. Execute
Run steps with:
- Idempotency keys
- Proof capture (screenshots, IDs, links)
- Retry logic (exponential backoff)
- Error handling

### 5. Verify
Confirm success:
- Verify proof bundles
- Check for errors
- Validate completion

### 6. Follow-through
Schedule check-ins if needed:
- High-risk actions require verification
- User-verifiable tasks get check-in reminders
- Next steps suggested

## Usage

```typescript
import { executeUniversal } from '@/lib/executeos/universal-executor'

const result = await executeUniversal(
  'Send email to john@example.com about the project',
  {
    userId: 'user-123',
    identityId: 'identity-456',
    threadId: 'thread-789',
  }
)

// Result includes:
// - success: boolean
// - stepsCompleted: number
// - proofs: proof bundles
// - followThrough: check-in schedule
```

## Integration Points

- **Action Resolver**: Determines execution path
- **Permission Engine**: Checks permissions before execution
- **Identity Vault**: Gets connected accounts
- **Proof Bundles**: Stores execution proofs
- **Browser Tasks**: Creates browser tasks for extension

## Safety

- **Permission Checks**: All steps check permissions first
- **Approval Gates**: Risky actions require approval
- **Proof Required**: All external actions produce proofs
- **Retry Logic**: Failed steps retry with backoff
- **Error Handling**: Errors are captured and reported

## Examples

### Native Execution
```
Objective: "Send email to john@example.com"
Path: native (Gmail connector)
Result: Email sent, proof: { id: "msg-123", link: "https://mail.google.com/..." }
```

### Browser Execution
```
Objective: "Submit job application on Indeed"
Path: browser (Chrome extension)
Result: Form submitted, proof: { screenshot: "...", link: "https://indeed.com/..." }
```

### Assisted Execution
```
Objective: "Update CRM record"
Path: assisted (no connector available)
Result: Checklist + copy packets provided to user
```

### Delegated Execution
```
Objective: "Create Zapier automation"
Path: delegated (API spec generated)
Result: API spec provided for external setup
```

### Cognitive Execution
```
Objective: "Unknown task"
Path: cognitive (no execution path)
Result: Answer + deliverables provided
```
