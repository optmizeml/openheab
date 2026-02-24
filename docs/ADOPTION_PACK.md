# ExecutionOS Adoption Pack v1

**The fastest possible path for external engineers to become passive and delete workflow engines.**

## Bootstrap Endpoint

**Public endpoint:** `GET /api/public/adopt/bootstrap?system={system}`

Returns minimal docker command template, env keys list, and docs link for mirror-worker adoption.

**Supported systems:** `jira`, `zendesk`, `slack`, `salesforce`, `okta`, `google`, `stripe`, `microsoft`

**Example:**
```bash
curl "https://app.executeos.com/api/public/adopt/bootstrap?system=jira"
```

**Response:**
```json
{
  "system": "jira",
  "docker_command": "docker run -d --name executionos-mirror-jira -e EXECUTIONOS_API_URL=${EXECUTIONOS_API_URL} ...",
  "env_keys": ["EXECUTIONOS_API_URL", "EXECUTIONOS_ORG_ID", "JIRA_BASE_URL", "JIRA_API_TOKEN"],
  "docs_url": "https://app.executeos.com/docs/adoption-pack/mirror-worker"
}
```

**Public page:** `/public/adopt/[system]` displays the same info in neutral formatting.

---

## GOAL

**Integration must take < 30 minutes for a senior engineer.**

**Engineers delete more code than they write.**

---

## QUICK START (5 Minutes)

### Step 1: Install CLI

```bash
npm install -g @executionos/collapse-cli
```

### Step 2: Scan Your Repository

```bash
collapse-cli scan ./your-repo -o scan-results.json
```

This detects:
- Cron jobs
- Polling loops
- Reconciliation code
- Workflow engines
- Retry logic

### Step 3: Generate Adapter

```bash
collapse-cli generate-adapter --system jira
# or xero, okta, custom
```

### Step 4: Deploy Mirror Worker

```bash
cd executionos-mirror-worker
docker build -t mirror-worker .
docker run -d \
  -e EXECUTIONOS_ORGANIZATION_ID="your-org-id" \
  -e EXECUTIONOS_EXTERNAL_SYSTEM="your-system" \
  -e EXECUTIONOS_API_KEY="your-key" \
  mirror-worker
```

### Step 5: Generate Proof-of-Deletion

```bash
collapse-cli proof --org your-org-id --system your-system -o proof.json
```

**Done. Integration complete in < 30 minutes.**

---

## COMPONENTS

### 1. Mirror Worker

Deployable service that:
- Subscribes to `/api/state/subscribe` (SSE)
- Replays from checkpoint on boot
- Applies OperationalState deterministically
- Enforces contracts (irreversible = read-only, etc.)
- Provides health/ready/metrics endpoints

**Location:** `packages/mirror-worker/`

**Deployment:** See `docs/MIRROR_WORKER_DEPLOYMENT.md`

### 2. Integration Collapse CLI

Commands:
- `scan` - Detect deletable code
- `generate-adapter` - Generate adapter skeleton
- `create-patch` - Create git patch for deletion
- `proof` - Generate Proof-of-Deletion report

**Location:** `packages/collapse-cli/`

### 3. Proof-of-Deletion Report

Metrics and validation:
- Lines removed estimate
- Cron jobs removed
- Workflows disabled
- Manual review minutes saved
- Replay determinism passed
- Idempotency passed
- Canonical reference coverage

**Endpoint:** `GET /api/enrollment/proof-of-deletion?org=&system=`

### 4. Golden Examples

Copy/paste examples:
- `examples/jira-passive/` - Jira integration
- `examples/xero-passive/` - Xero integration
- `examples/okta-passive/` - Okta integration

Each includes:
- Adapter implementation
- Deployment scripts
- Replay tests
- Deleted files list

---

## INTEGRATION PATTERN

### Before (500+ lines)

```typescript
// Workflow engine
async function processInvoice(invoiceId: string) {
  const invoice = await getInvoice(invoiceId)
  if (invoice.status === 'pending') {
    await verifyPayment(invoiceId)
    await updateStatus(invoiceId, 'paid')
  }
}

// Polling job
setInterval(async () => {
  const invoices = await getPendingInvoices()
  for (const invoice of invoices) {
    await checkStatus(invoice.id)
  }
}, 60000)

// Reconciliation
async function reconcileState() {
  const local = await getLocalState()
  const remote = await getRemoteState()
  if (local !== remote) {
    await syncState(local, remote)
  }
}
```

### After (50 lines)

```typescript
import { MirrorWorker } from '@executionos/mirror-worker'
import { YourAdapter } from './adapter'

const worker = new MirrorWorker({
  organizationId: 'your-org-id',
  externalSystem: 'your-system',
  executionosApiUrl: 'https://api.executionos.com',
  adapter: new YourAdapter(),
})

await worker.start()
```

**Code deleted: 500+ lines**  
**Code written: 50 lines**

---

## REQUIREMENTS MET

✅ **Integration < 30 minutes** - CLI + examples make it fast  
✅ **Works without touching core app** - Deploy as separate worker  
✅ **Deployable as single service** - Docker container  
✅ **Deterministic replay** - Test included  
✅ **Idempotency guarantees** - Built into adapter  
✅ **Proof-of-Deletion report** - CLI + endpoint  
✅ **Automated PR/patch** - `create-patch` command  

---

## NON-NEGOTIABLES ENFORCED

✅ **No decision endpoints** - Only OperationalState  
✅ **No prompt-based logic** - Only deterministic mapping  
✅ **All tested** - Replay determinism, idempotency, contracts  

---

## SUCCESS METRICS

After integration:
- ✅ More code deleted than written
- ✅ Zero polling jobs
- ✅ Zero reconciliation logic
- ✅ Zero workflow engines
- ✅ Only state mirroring

---

## ZERO-TOUCH CONNECTORS

Connect Jira, Zendesk, or Slack once (Org → Integrations → Connectors). After that, ExecutionOS posts closure blocks (verification link + event id, no PII) into tickets and channels when outcomes finalize. Connect once; closure blocks appear automatically. See `docs/ZERO_TOUCH_CONNECTORS_USER_GUIDE.md` and `docs/CLOSURE_BLOCK_STANDARD.md`.

---

## NEXT STEPS

1. **Scan your repo** - `collapse-cli scan ./repo`
2. **Generate adapter** - `collapse-cli generate-adapter --system your-system`
3. **Deploy worker** - See deployment guide
4. **Delete code** - Use `create-patch` or manual deletion
5. **Generate proof** - `collapse-cli proof --org X --system Y`

**Integration complete. Code deleted. System simplified.**
