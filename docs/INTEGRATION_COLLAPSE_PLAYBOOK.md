# Integration Collapse Playbook

**Step-by-step guide to delete workflow engines and become passive.**

---

## PREREQUISITES

- Senior engineer (30 minutes)
- ExecutionOS organization ID
- External system identifier
- Access to your codebase

---

## STEP 1: SCAN REPOSITORY (5 minutes)

```bash
# Install CLI
npm install -g @executionos/collapse-cli

# Scan for deletable code
collapse-cli scan ./your-repo -o scan-results.json
```

**Output:**
- Cron jobs detected
- Polling loops detected
- Reconciliation code detected
- Estimated LOC deletable

**Review:** Check `scan-results.json` to see what will be deleted.

---

## STEP 2: GENERATE ADAPTER (5 minutes)

```bash
# Generate adapter for your system
collapse-cli generate-adapter --system jira
# or: xero, okta, custom

# Review generated adapter
cat executionos-adapter/adapter.ts
```

**Action:** Complete TODO items in adapter to map ExecutionOS states to your system.

**Example:**
```typescript
async apply(state: OperationalState): Promise<void> {
  if (state.subject.type === 'invoice' && state.state === 'paid') {
    await this.updateInvoiceStatus(state.subject.fingerprint, 'PAID')
  }
}
```

---

## STEP 3: DEPLOY MIRROR WORKER (10 minutes)

### Option A: Docker (Local Testing)

```bash
cd packages/mirror-worker
docker build -t mirror-worker .
docker run -d \
  -e EXECUTIONOS_ORGANIZATION_ID="your-org-id" \
  -e EXECUTIONOS_EXTERNAL_SYSTEM="your-system" \
  -e EXECUTIONOS_API_KEY="your-key" \
  -e DATABASE_URL="postgres://..." \
  -p 3000:3000 \
  mirror-worker
```

### Option B: Render/Fly.io/ECS

See `docs/MIRROR_WORKER_DEPLOYMENT.md`

**Verify:**
```bash
curl http://localhost:3000/health
curl http://localhost:3000/ready
curl http://localhost:3000/metrics
```

---

## STEP 4: TEST REPLAY (5 minutes)

```bash
# Run determinism test
cd packages/mirror-worker
npm run test:determinism
```

**Expected:** ✅ PASSED - Replay determinism verified

**If failed:** Check adapter idempotency logic.

---

## STEP 5: DELETE CODE (5 minutes)

### Option A: Use Patch (Automated)

```bash
collapse-cli create-patch --repo ./your-repo -o integration-collapse.patch
git apply integration-collapse.patch
```

### Option B: Manual Deletion

Delete files identified in scan:
- Workflow engines
- Polling jobs
- Reconciliation code
- Retry logic

**Verify:** Run tests to ensure core app still works.

---

## STEP 6: GENERATE PROOF (5 minutes)

```bash
collapse-cli proof \
  --org your-org-id \
  --system your-system \
  --repo ./your-repo \
  -o proof-of-deletion.json
```

**Output:** `proof-of-deletion.json` with:
- Lines removed estimate
- Cron jobs removed
- Workflows disabled
- Manual review minutes saved
- Replay determinism passed
- Idempotency passed

---

## VERIFICATION CHECKLIST

After integration, verify:

- ✅ Mirror worker is running (`/health` returns 200)
- ✅ Events are being processed (`/metrics` shows `events_processed > 0`)
- ✅ No errors in logs
- ✅ Replay determinism test passes
- ✅ Idempotency test passes
- ✅ Workflow engines deleted
- ✅ Polling jobs removed
- ✅ Reconciliation code removed
- ✅ Core app still works

---

## ROLLBACK PLAN

If something goes wrong:

1. **Stop mirror worker** - `docker stop <container>` or scale down service
2. **Restore deleted code** - `git checkout <commit-before-deletion>`
3. **Re-enable polling** - Restore cron jobs temporarily
4. **Debug adapter** - Check logs for mapping errors

**Note:** Mirror worker is read-only - it won't break your system if it fails.

---

## POST-INTEGRATION

### Monitor Metrics

```bash
# Check health
curl http://localhost:3000/health

# Check metrics
curl http://localhost:3000/metrics
```

### Verify State Mirroring

1. Check that states are being applied to your database
2. Verify contract enforcement (irreversible = read-only)
3. Confirm no local workflow execution

### Celebrate

**You've deleted more code than you wrote.**

**Your system is now passive.**

**ExecutionOS handles everything.**

---

## TROUBLESHOOTING

### Worker not processing events

- Check SSE connection: `curl http://localhost:3000/health`
- Verify API key: `EXECUTIONOS_API_KEY` is set
- Check logs: `docker logs <container>`

### States not applying

- Check adapter `apply()` method
- Verify database connection
- Check contract enforcement (irreversible blocking writes?)

### Replay determinism failed

- Verify adapter is idempotent
- Check that same state applied twice = same result
- Review `getStateHash()` implementation

---

## SUCCESS CRITERIA

✅ **Integration complete in < 30 minutes**  
✅ **More code deleted than written**  
✅ **Zero polling jobs**  
✅ **Zero reconciliation logic**  
✅ **Zero workflow engines**  
✅ **Only state mirroring**  
✅ **Replay determinism passed**  
✅ **Idempotency passed**  

---

**Integration Collapse Complete.**

**System is Passive.**

**Workflow Engines Deleted.**
