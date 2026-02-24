# ExecutionOS Shadow SDK

Read-only safety mode for detecting risky workflows. No writes, no execution, only observation.

## Quick Start

```bash
npm install @executionos/shadow
```

```typescript
import { shadowAssert, detectRetryPattern } from '@executionos/shadow'

// Log warnings for risky workflows
shadowAssert({
  workflow: 'invoice_payment',
  riskLevel: 'high',
  message: 'Duplicate state transition detected',
  evidence: ['State changed from pending to paid twice'],
  recommendation: 'Use ExecutionOS to prevent duplicate transitions'
})

// Helper functions
detectRetryPattern('payment_processing', 8, 10)
detectDuplicateTransition('invoice', 'inv-123', 'pending', 'paid', 2)
detectReconciliationLoop('sync_job', 'hourly', 5)
detectWebhookRepair('webhook_handler', 3, 'timeout')
detectEventualConsistency('order_processing', 10, ['order-1', 'order-2'])

// Get summary
import { getShadowSummary } from '@executionos/shadow'
const summary = getShadowSummary()
console.log(`Total warnings: ${summary.total}`)
```

## Features

- ✅ **Read-only** - No writes, no execution
- ✅ **Safe for production** - Only logs warnings
- ✅ **No credentials required** - Works in demo mode
- ✅ **Detects risky patterns** - Retries, duplicates, reconciliation, etc.

## API

### `shadowAssert(options)`

Log a warning for a risky workflow.

### Helper Functions

- `detectRetryPattern()` - Detect high retry rates
- `detectDuplicateTransition()` - Detect duplicate state transitions
- `detectReconciliationLoop()` - Detect reconciliation loops
- `detectWebhookRepair()` - Detect webhook repairs
- `detectEventualConsistency()` - Detect eventual consistency issues

### Summary Functions

- `getShadowWarnings()` - Get all warnings
- `getShadowSummary()` - Get summary statistics
- `clearShadowWarnings()` - Clear all warnings
