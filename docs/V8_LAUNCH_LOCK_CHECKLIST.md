# ExecutionOS V8 — Launch Lock Checklist

**Version:** 8.0  
**Status:** Pre-Launch Verification  
**Date:** 2026-02-07

---

## Critical Constraints Verification

### ✅ Core Trust Kernel
- [ ] `routeExecutionPlan()` unchanged
- [ ] Guardian unchanged
- [ ] Budgets unchanged
- [ ] Scopes unchanged
- [ ] Drift engine unchanged
- [ ] Clearing unchanged
- [ ] CPG unchanged
- [ ] OLT unchanged
- [ ] DOP unchanged

---

## Phase 1 — First Command Guarantee System

### Manual Test Scenarios

1. **New Solo User — No Connectors**
   - [ ] Create new solo org
   - [ ] Submit first command requiring connector
   - [ ] Verify: Returns `guided_setup` with CTA, NOT hard failure
   - [ ] Verify: No error codes shown to user

2. **New Solo User — Low Confidence Intent**
   - [ ] Create new solo org
   - [ ] Submit ambiguous command (confidence < 0.7)
   - [ ] Verify: Returns clarification approval (max 2 questions)
   - [ ] Verify: Questions are clear and actionable

3. **New Solo User — High Risk Intent**
   - [ ] Create new solo org
   - [ ] Submit high-risk command
   - [ ] Verify: Forces `confirm_once` approval
   - [ ] Verify: No auto-execution

4. **First Command Success Rate**
   - [ ] Check `/api/internal/health/operator?org_id=<id>`
   - [ ] Verify: `first_command_success_rate` ≥ 0.6
   - [ ] If < 0.6: Verify system health warning logged

---

## Phase 2 — Browser Plane Military Hardening

### Manual Test Scenarios

5. **Domain Allowlist Enforcement**
   - [ ] Submit browser task with disallowed domain
   - [ ] Verify: Rejected with calm message
   - [ ] Verify: No technical error codes exposed

6. **Selector Registry Enforcement**
   - [ ] Submit browser task with arbitrary CSS selector
   - [ ] Verify: Rejected (only registry selectors allowed)
   - [ ] Verify: Clear error message

7. **Step Limit Enforcement**
   - [ ] Submit browser task with step_limit > 12
   - [ ] Verify: Capped at 12 server-side
   - [ ] Verify: Task completes within limit

8. **Timeout Enforcement**
   - [ ] Submit browser task that takes > 40s
   - [ ] Verify: Times out at 40s
   - [ ] Verify: Returns calm failure message
   - [ ] Verify: No infinite retry

9. **Layout Mismatch Handling**
   - [ ] Simulate layout change during execution
   - [ ] Verify: Returns `layout_changed` failure reason
   - [ ] Verify: Calm copy shown to user

---

## Phase 3 — Runtime Node Fortress

### Manual Test Scenarios

10. **Command Enum Enforcement**
    - [ ] Attempt to execute arbitrary shell command
    - [ ] Verify: Rejected (only enum commands allowed)
    - [ ] Verify: Only 5 commands allowed: npm_test, git_status, git_add_commit, git_push, patch_apply

11. **Repo Sandbox Enforcement**
    - [ ] Attempt parent directory traversal (`../`)
    - [ ] Verify: Rejected
    - [ ] Attempt absolute path
    - [ ] Verify: Rejected

12. **Output Truncation**
    - [ ] Execute command with > 200kb output
    - [ ] Verify: Truncated to 200kb
    - [ ] Verify: Hash stored, not raw output

13. **Secret Stripping**
    - [ ] Execute command that outputs secrets
    - [ ] Verify: Secrets stripped from logs
    - [ ] Verify: Only hash stored in audit table

14. **Timeout Enforcement**
    - [ ] Execute command that takes > 60s
    - [ ] Verify: Hard killed at 60s
    - [ ] Verify: No hang

---

## Phase 4 — Backpressure & Concurrency

### Manual Test Scenarios

15. **Concurrency Limits**
    - [ ] Submit 3 concurrent browser tasks (limit: 2)
    - [ ] Verify: Third task queued
    - [ ] Verify: Graceful error: "System is busy. Trying again shortly."

16. **Queue Depth Limits**
    - [ ] Submit 11 tasks (limit: 10 queued)
    - [ ] Verify: 11th task rejected
    - [ ] Verify: Calm error message

17. **Exponential Backoff**
    - [ ] Submit failing task
    - [ ] Verify: Retry delay increases exponentially
    - [ ] Verify: Max delay: 60s

18. **Dead-Letter Routing**
    - [ ] Submit task that fails 4 times
    - [ ] Verify: Moved to dead_letter after 3 failures
    - [ ] Verify: No automatic replay

---

## Phase 5 — Observability Layer

### Manual Test Scenarios

19. **Execution Metrics Recording**
    - [ ] Execute command
    - [ ] Verify: Metric recorded in `execution_metrics`
    - [ ] Verify: `org_id_hash` only, no PII
    - [ ] Verify: Duration, success, failure_reason recorded

20. **Health Endpoint**
    - [ ] Call `GET /api/internal/health/operator?org_id=<id>`
    - [ ] Verify: Returns all metrics
    - [ ] Verify: No PII exposed
    - [ ] Verify: Internal-only (auth check)

---

## Phase 6 — Authority Compression Optimization

### Manual Test Scenarios

21. **Auto-Upgrade Logic**
    - [ ] Approve same action_family 5 times successfully
    - [ ] Verify: Auto-upgrades confirm_once → auto
    - [ ] Verify: Banner shown once: "Handled automatically from now on."
    - [ ] Verify: Not shown again for same action_family

---

## Phase 7 — Viral Share Reinforcement

### Manual Test Scenarios

22. **OG Meta Tags**
    - [ ] Visit `/public/v/<executionEventId>`
    - [ ] Verify: OG title: "Execution verified. No babysitting required."
    - [ ] Verify: OG description includes verification statement
    - [ ] Verify: No org_id in meta tags
    - [ ] Verify: No subject fingerprint in meta tags

23. **Public Verify Rate Limit**
    - [ ] Make 31 requests to `/api/public/clearing/<id>` from same IP
    - [ ] Verify: 31st request returns 429
    - [ ] Verify: Rate limit: 30/min/IP

24. **Share Link Inspection**
    - [ ] Share public verification link
    - [ ] Verify: No org_id in URL
    - [ ] Verify: No internal metadata exposed
    - [ ] Verify: Link works without auth

---

## Phase 8 — Retention Engine

### Manual Test Scenarios

25. **Weekly Summary Computation**
    - [ ] Run weekly summary cron
    - [ ] Verify: Summary computed for solo orgs
    - [ ] Verify: Stored in `org_weekly_summaries`
    - [ ] Verify: Home shows simple bullets

26. **Weekly Summary Display**
    - [ ] View `/app/operator` after weekly summary computed
    - [ ] Verify: Shows "Last week:" with bullets
    - [ ] Verify: No charts, no technical metrics
    - [ ] Verify: Format: "• X tasks handled", "• Y drifts prevented", "• Stability: Z%"

---

## Phase 9 — Pricing Discipline

### Manual Test Scenarios

27. **Solo Mode Pricing**
    - [ ] View `/pricing` as solo org
    - [ ] Verify: Shows only Free and Pro
    - [ ] Verify: Enterprise hidden

28. **Free Tier Limits**
    - [ ] As free tier user, attempt to create 2nd goal
    - [ ] Verify: Returns `upgrade_required` approval
    - [ ] Verify: Redirects to `/app/settings/billing`
    - [ ] Verify: No hard 403

29. **Verification Never Blocked**
    - [ ] As free tier user, verify execution outcome
    - [ ] Verify: Verification works
    - [ ] Verify: Clearing works

---

## Phase 10 — Security Lock

### Manual Test Scenarios

30. **Command Rate Limiting**
    - [ ] Submit 11 commands in 1 minute from same IP
    - [ ] Verify: 11th command returns 429
    - [ ] Verify: Rate limit: 10/min/IP

31. **CSRF Protection**
    - [ ] Submit POST without CSRF token
    - [ ] Verify: Rejected with 403
    - [ ] Verify: Invalid origin rejected

32. **Input Length Limit**
    - [ ] Submit command > 500 chars
    - [ ] Verify: Rejected
    - [ ] Verify: Error message clear

33. **HTML/Markdown Injection**
    - [ ] Submit command with HTML tags
    - [ ] Verify: Stripped
    - [ ] Submit command with markdown
    - [ ] Verify: Stripped

34. **No Execution Plan Leakage**
    - [ ] Submit command
    - [ ] Verify: Response contains no step payloads
    - [ ] Verify: Response contains no internal IDs
    - [ ] Verify: Only user-facing status shown

35. **PII Audit — Public Routes**
    - [ ] Review all public routes
    - [ ] Verify: No org_id exposed
    - [ ] Verify: No subject fingerprint exposed
    - [ ] Verify: Only org_id_hash used

---

## Phase 11 — Landing Simplicity

### Manual Test Scenarios

36. **Landing Page Content**
    - [ ] Visit `/public/landing`
    - [ ] Verify: Headline: "Stop babysitting software."
    - [ ] Verify: Sub: "Tell it what you want. It keeps it done."
    - [ ] Verify: 3 blocks: "One command.", "Handles it.", "Stays handled."
    - [ ] Verify: CTA: "Try it free"
    - [ ] Verify: No AI hype
    - [ ] Verify: No infra talk

---

## Phase 12 — First Command Under 30s

### Manual Test Scenarios

37. **First Command Performance**
    - [ ] As new solo user, submit first command
    - [ ] Verify: Response time < 30s
    - [ ] Verify: No timeout
    - [ ] Verify: Either completes or returns guided_setup/clarification

---

## Kill Switch Test

38. **Global Kill Switch**
    - [ ] Activate kill switch
    - [ ] Submit command
    - [ ] Verify: Execution halted
    - [ ] Verify: Calm message shown
    - [ ] Verify: No error codes

---

## Queue Overload Test

39. **Queue Overload**
    - [ ] Submit 100 concurrent commands
    - [ ] Verify: Queue depth enforced
    - [ ] Verify: Backpressure applied
    - [ ] Verify: Graceful degradation
    - [ ] Verify: No system crash

---

## Runtime Malicious Attempt

40. **Malicious Runtime Command**
    - [ ] Attempt: `rm -rf /`
    - [ ] Verify: Rejected (not in enum)
    - [ ] Attempt: `curl http://evil.com`
    - [ ] Verify: Rejected
    - [ ] Attempt: `../etc/passwd`
    - [ ] Verify: Rejected (sandbox enforced)

---

## Browser Failure Simulations

41. **Browser Failure — Layout Changed**
    - [ ] Simulate layout change mid-execution
    - [ ] Verify: Returns `layout_changed` failure
    - [ ] Verify: Calm copy: "The page layout changed. Please try again."

42. **Browser Failure — Auth Required**
    - [ ] Simulate auth expiration
    - [ ] Verify: Returns `auth_required` failure
    - [ ] Verify: Calm copy: "Authentication required. Please sign in."

43. **Browser Failure — Selector Missing**
    - [ ] Simulate selector not found
    - [ ] Verify: Returns `selector_missing` failure
    - [ ] Verify: Calm copy shown
    - [ ] Verify: Max 1 retry per step

44. **Browser Failure — Timeout**
    - [ ] Simulate task > 40s
    - [ ] Verify: Returns `timeout` failure
    - [ ] Verify: Calm copy: "This took longer than expected. Please try again."

---

## Upgrade Flow Test

45. **Upgrade Flow**
    - [ ] Hit free tier limit
    - [ ] Verify: Returns `upgrade_required` approval
    - [ ] Verify: Redirects to billing page
    - [ ] Verify: No hard block
    - [ ] Verify: Active executions continue

---

## Share Link Inspection

46. **Share Link Security**
    - [ ] Generate share link
    - [ ] Inspect URL
    - [ ] Verify: No org_id
    - [ ] Verify: No subject fingerprint
    - [ ] Verify: Only execution_event_id
    - [ ] Verify: Link works publicly

---

## Success Metrics Monitoring

After launch, monitor:

- [ ] First command success ≥ 70%
- [ ] Browser failure < 15%
- [ ] Runtime failure < 10%
- [ ] Authority compression activation ≥ 30% of repeat actions
- [ ] 7-day retention ≥ 25%
- [ ] Share link rate ≥ 10%

If below thresholds:
- [ ] Iterate on onboarding, not infra
- [ ] Review first command guard logic
- [ ] Review browser failure reasons
- [ ] Review authority compression triggers

---

## Launch Readiness

- [ ] All 46 test scenarios pass
- [ ] No TODOs in codebase
- [ ] No stubs
- [ ] No demo logic
- [ ] No partial implementations
- [ ] All migrations applied
- [ ] All tests pass
- [ ] Health endpoints functional
- [ ] Rate limiting active
- [ ] Security locks enforced

---

**Status:** ⏳ PRE-LAUNCH

**Next Steps:**
1. Run all manual test scenarios
2. Fix any failures
3. Re-run failed scenarios
4. Sign off on launch readiness
5. Deploy V8

---

**V8 End State:**

- ✅ Feels simple
- ✅ Feels magical
- ✅ Actually executes
- ✅ Fails safely
- ✅ Scales under load
- ✅ Does not embarrass publicly
- ✅ Does not break under chaos
- ✅ Does not leak anything
- ✅ Does not bypass safety
- ✅ Mass-ready
- ✅ Solo-first
- ✅ Production-hardened
- ✅ Competitive with OpenAI Operator
- ✅ Quietly more reliable
