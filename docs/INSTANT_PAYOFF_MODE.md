# ExecutionOS Instant Payoff Mode

**Provide value BEFORE integration. Experience benefit in <60 seconds.**

---

## GOAL

Show developers the value of ExecutionOS **before** they integrate. They must experience benefit in **<60 seconds**.

---

## COMPONENTS

### 1. collapse-cli simulate ✅

**Command:** `collapse-cli simulate --source <logfile>` or `--live <base_url>`

**Detects:**
- ✅ Retries
- ✅ Reconciliation loops
- ✅ Webhook repairs
- ✅ Duplicate state transitions
- ✅ Eventual consistency patterns

**Output:**
- ✅ Prevented manual reviews
- ✅ Disputes prevented
- ✅ Polling eliminated
- ✅ Engineer hours saved
- ✅ Cost estimate
- ✅ List of removable files

**Example:**
```bash
collapse-cli simulate --source app.log -o simulation.json
```

**Output:**
```
📊 INSTANT PAYOFF SUMMARY
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
💰 Cost Savings: $1,250.00/month
⏱️  Engineer Hours Saved: 45/month
👀 Manual Reviews Prevented: 120/month
⚖️  Disputes Prevented: 8/month
🔄 Polling Eliminated: 5 patterns
📁 Files to Remove: 12
📈 ROI: 3 days
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

---

### 2. Truth Shadow Service ✅

**Endpoint:** `GET /api/shadow?target=<domain>`

**Features:**
- ✅ Passive observation only (read-only)
- ✅ No credentials required
- ✅ Safe for production systems
- ✅ Compares local observed state vs provider/public signals
- ✅ Detects divergences
- ✅ Returns drift report

**Example:**
```bash
curl "https://api.executionos.com/api/shadow?target=example.com&format=ui"
```

**Response:**
```json
{
  "version": "1.0.0",
  "report_type": "drift",
  "title": "Truth Shadow - Drift Report for example.com",
  "summary": {
    "human_readable": "Observed 15 divergences (8 high confidence)...",
    "machine_readable": {
      "cost_savings_per_month": 2250,
      "engineer_hours_saved_per_month": 15,
      "disputes_prevented_per_month": 5
    }
  }
}
```

---

### 3. SDK Shadow Mode ✅

**Package:** `@executionos/shadow`

**Function:** `shadowAssert()`

**Features:**
- ✅ Logs warnings for risky workflows
- ✅ No writes, read-only safety
- ✅ No credentials required
- ✅ Safe for production systems
- ✅ Helper functions for common patterns

**Example:**
```typescript
import { shadowAssert, detectRetryPattern } from '@executionos/shadow'

// Log warnings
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

**Output:**
```
🟠 [Shadow] invoice_payment: Duplicate state transition detected
   Evidence: ['State changed from pending to paid twice']
   Recommendation: Use ExecutionOS to prevent duplicate transitions
```

---

### 4. Report UI JSON Format ✅

**Machine-readable + Human-readable reports**

**Format:**
```json
{
  "version": "1.0.0",
  "generated_at": "2024-01-01T00:00:00Z",
  "report_type": "simulation",
  "title": "Instant Payoff Mode - Value Before Integration",
  "summary": {
    "human_readable": "Analysis detected 25 patterns...",
    "machine_readable": {
      "cost_savings_per_month": 1250,
      "engineer_hours_saved_per_month": 45,
      "disputes_prevented_per_month": 8,
      "manual_reviews_prevented_per_month": 120,
      "polling_patterns_eliminated": 5,
      "files_to_remove": 12,
      "integration_time_minutes": 30,
      "roi_days": 3
    }
  },
  "sections": [
    {
      "id": "retries",
      "title": "Retry Patterns Detected",
      "human_readable": "Found 5 retry patterns...",
      "machine_readable": { "count": 5 },
      "severity": "warning",
      "actionable": true,
      "action": {
        "type": "integrate_executionos",
        "description": "Replace retry logic with ExecutionOS state stream"
      }
    }
  ],
  "next_steps": [
    {
      "step": 1,
      "title": "Review Detected Patterns",
      "description": "Review the detected patterns...",
      "estimated_time_minutes": 5
    }
  ]
}
```

---

## QUICK START (<60 seconds)

### Option 1: Simulate from Logs

```bash
# 1. Install CLI
npm install -g @executionos/collapse-cli

# 2. Run simulation
collapse-cli simulate --source app.log

# Result: Instant value report in <60 seconds
```

### Option 2: Shadow SDK

```bash
# 1. Install SDK
npm install @executionos/shadow

# 2. Add to your code
import { detectRetryPattern } from '@executionos/shadow'
detectRetryPattern('payment', 8, 10)

# Result: Instant warnings in <60 seconds
```

### Option 3: Truth Shadow Service

```bash
# 1. Call endpoint
curl "https://api.executionos.com/api/shadow?target=example.com&format=ui"

# Result: Instant drift report in <60 seconds
```

---

## CONSTRAINTS MET

✅ **Read-only only** - No writes, no execution  
✅ **No credentials required** - Works in demo mode  
✅ **Safe for production** - Only observation  
✅ **No workflow execution** - Only detection  
✅ **Focus on inconsistency** - Reveals wasted work  

---

## VALUE PROPOSITION

**Before Integration:**
- ❌ Don't know what problems exist
- ❌ Don't know cost of problems
- ❌ Don't know ROI of integration

**After Instant Payoff Mode:**
- ✅ Know exactly what problems exist
- ✅ Know exact cost savings
- ✅ Know ROI in days
- ✅ Know files to remove
- ✅ Know integration time

**Result: Confident integration decision in <60 seconds.**

---

## FILES CREATED

- `packages/collapse-cli/src/simulate.ts` - Simulation command
- `app/api/shadow/route.ts` - Truth Shadow Service endpoint
- `packages/shadow/src/index.ts` - Shadow SDK
- `lib/standard/report-ui.ts` - Report UI JSON format
- `docs/INSTANT_PAYOFF_MODE.md` - This documentation

---

**Instant Payoff Mode Complete.**

**Value before integration.**

**Benefit in <60 seconds.**
