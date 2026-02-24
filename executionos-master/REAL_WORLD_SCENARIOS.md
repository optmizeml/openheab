# Real World Scenarios (Behavioral Checklist)

ExecutionOS must behave correctly in these scenarios. Code paths and acceptance criteria are documented here.

---

## Scenario A — Session expired mid-run

| Field | Detail |
|-------|--------|
| **Trigger** | Run hits a page that requires login; session cookies expired. |
| **Expected behavior** | Detect login wall → mark session health `expired` → pause run (blocked) → user reconnects → resume same run → complete. |
| **Code paths** | Worker: `markSessionExpired` (packages/browser device/health + sessionManager). finalizeRun: result `blocked` → Responsibility `needs_you`. Connect complete: reset blocked nodes, enqueue same runId (apps/web api/browser/connect/complete). |
| **Acceptance** | Same TaskRun id before and after reconnect; no new TaskRun created. |
| **Manual test** | Start a run that navigates to a site; expire session (clear cookies or wait); trigger run; see blocked; complete connect flow; confirm run resumes and completes. |
| **Automated** | Partial: sameRunIdResume.test.ts (createRunFromGraph refuses new run when blocked exists). Connect complete logic resets nodes for same runId. |

---

## Scenario B — CAPTCHA encountered

| Field | Detail |
|-------|--------|
| **Trigger** | Site shows CAPTCHA during run. |
| **Expected behavior** | Detect captcha → session health `captcha` → needs_you → user solves → resume same run → verify success. |
| **Code paths** | Worker escalation: `markSessionCaptcha` (setSessionHealth). finalizeRun: blocked → needs_you. Connect/retry: same runId resume. |
| **Acceptance** | Session health = captcha; responsibility status = needs_you; after user action, run resumes (same runId). |
| **Manual test** | Use a test site that shows CAPTCHA; run task; solve CAPTCHA in connect flow; confirm resume. |
| **Automated** | Partial: session health set to captcha via setSessionHealth; finalizeRun blocked→needs_you tested. |

---

## Scenario C — 2FA required

| Field | Detail |
|-------|--------|
| **Trigger** | Site requires 2FA code. |
| **Expected behavior** | Detect 2FA → session health `needs_user` → needs_you → user enters code → resume automatically. |
| **Code paths** | `markSessionNeedsUser` (setSessionHealth). finalizeRun: blocked → needs_you. Connect complete: unblock nodes, enqueue same runId. |
| **Acceptance** | Health = needs_user; after connect complete, same runId continues. |
| **Manual test** | Run on site with 2FA; complete 2FA in browser; trigger connect complete; run continues. |
| **Automated** | Partial: same runId contract + setSessionHealth. |

---

## Scenario D — Approval denied then rerun

| Field | Detail |
|-------|--------|
| **Trigger** | User denies confirm_commit; later reruns. |
| **Expected behavior** | Deny → run paused/cancelled; rerun resumes same run (no new run); no success until user approves. |
| **Code paths** | Operator: cancel_run or skip; finalizeRun cancelled → Responsibility paused. Resume: same runId, enqueue runnable nodes. |
| **Acceptance** | Denied run does not finalize success; rerun uses same runId; idempotency prevents duplicate side effects. |
| **Manual test** | Start run with confirm_commit; deny; resume run; approve on retry; verify single commit. |
| **Automated** | Partial: finalizeRun cancelled→paused; createRunFromGraph refuses new run when blocked. |

---

## Scenario E — Website layout changed (selector missing)

| Field | Detail |
|-------|--------|
| **Trigger** | Selector no longer matches; node fails with SELECTOR_MISSING. |
| **Expected behavior** | Repair attempt (if any) → then fallback path activated → continue → verify. |
| **Code paths** | Graph: node has onFailure/fallbackOf (compiler templates). Worker: handle node failure, activate fallback branch. |
| **Acceptance** | Fallback branch runs once; run completes or fails after fallback exhausted. |
| **Manual test** | Use template with fallback; mock selector failure; confirm fallback path runs. |
| **Automated** | Partial: graph schemas and templates have fallback nodes; repair/fallback in worker. |

---

## Scenario F — Side-effect idempotency on rerun

| Field | Detail |
|-------|--------|
| **Trigger** | Rerun invoked after partial completion; node that did payment/submit would run again. |
| **Expected behavior** | Idempotency key (runId + nodeId + tool + input) matches existing completed node → reuse result; no duplicate action. |
| **Code paths** | graphOrchestrator: computeIdempotencyKey; Node.idempotencyKey unique; worker checks completed tool call before executing. |
| **Acceptance** | No duplicate financial/submit actions when rerunning same run. |
| **Manual test** | Complete a run with payment node; rerun same run; verify payment node skipped or reused. |
| **Automated** | Partial: idempotency key in graphOrchestrator; ToolCall idempotencyKey in schema. |

---

## Scenario G — Worker restart

| Field | Detail |
|-------|--------|
| **Trigger** | Worker process restarts while jobs in queue. |
| **Expected behavior** | Queue (BullMQ) persists jobs; worker restarts and processes same jobId; run preserved; no duplicate side effects (idempotency). |
| **Code paths** | Queue: jobId = `node-${runId}-${nodeId}`; worker processNode loads run/task from DB. |
| **Acceptance** | Same jobId re-processed safely; run state in DB; idempotency prevents double execution. |
| **Manual test** | Start run; kill worker mid-node; restart worker; confirm run continues. |
| **Automated** | Manual / infrastructure. |

---

## Scenario H — Server restart

| Field | Detail |
|-------|--------|
| **Trigger** | App server restarts. |
| **Expected behavior** | Queue resumes; runs continue; no new runs created for blocked tasks. |
| **Code paths** | Redis/BullMQ persistence; createRunFromGraph refuses new run when active/blocked run exists. |
| **Acceptance** | After restart, in-flight runs can be re-enqueued; connect/retry still uses same runId. |
| **Manual test** | Start run; restart server; trigger retry or connect complete; same runId. |
| **Automated** | Partial: sameRunIdResume contract test. |

---

## Scenario I — Domain outage / circuit breaker

| Field | Detail |
|-------|--------|
| **Trigger** | Domain unreachable or degraded. |
| **Expected behavior** | Domain health degraded; delay retry; responsibility stays active; no silent abandon. |
| **Code paths** | reliability/metrics: DomainHealth, isDomainDegraded; worker may delay or skip run; monitor keeps responsibility enabled. |
| **Acceptance** | Responsibility status remains active; next interval retries; no permanent failure without user visibility. |
| **Manual test** | Mark domain degraded; create responsibility; confirm monitor does not disable; when domain ok, run succeeds. |
| **Automated** | Partial: DomainHealth in schema; metrics update. |

---

## Scenario J — Until_resolved keeps trying until verified success

| Field | Detail |
|-------|--------|
| **Trigger** | Responsibility with scheduleType until_resolved; run fails or blocked. |
| **Expected behavior** | Monitor stays enabled; retries until verified success; then status satisfied, monitor disabled. |
| **Code paths** | finalizeRun: success + until_resolved → Responsibility satisfied, Monitor enabled=false, status=resolved. Blocked → needs_you. Failed → active (retry) or error. Monitor worker re-enqueues. |
| **Acceptance** | Until verified success, responsibility not satisfied; after verified success, status = satisfied. |
| **Manual test** | Create until_resolved responsibility; fail once; retry; succeed with 2 verifiers; confirm satisfied. |
| **Automated** | Partial: finalizeRun satisfied mapping; until_resolved monitor mode. |

---

## Summary

| Scenario | Covered | Partial | Manual |
|---------|---------|---------|--------|
| A Session expired | ✓ | ✓ | ✓ |
| B CAPTCHA | ✓ | ✓ | ✓ |
| C 2FA | ✓ | ✓ | ✓ |
| D Approval denied | ✓ | ✓ | ✓ |
| E Selector missing | ✓ | ✓ | ✓ |
| F Idempotency | ✓ | ✓ | ✓ |
| G Worker restart | - | - | ✓ |
| H Server restart | ✓ | ✓ | ✓ |
| I Domain outage | ✓ | ✓ | ✓ |
| J Until_resolved | ✓ | ✓ | ✓ |
