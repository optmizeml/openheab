# V12.4 — Production Incident Playbook

Controlled rollout layer. **Never expose this document publicly.**

---

## 1. Manually set exposure percent

- **Env:** `V12_3_EXPOSURE_PERCENT=0` to `100` (default `5`).
- **Runtime (in-memory):** Code can call `setV12_3ExposureLevel(percent)` (e.g. from cron or admin tool). Resets on deploy; env is source of truth on startup.
- **Effect:** Orgs are bucketed by stable hash; `bucket < exposure_level` → V12.3 path; else V12.2 fallback.

---

## 2. Flip kill switch

- **Env:** `V12_3_GLOBAL_KILL_SWITCH=true` (or `1`). Requires restart or redeploy to take effect.
- **Effect:** All orgs fall back to V12.2 routing; exposure percent ignored. Verification and clearing are never disabled.
- **To revert:** Set `V12_3_GLOBAL_KILL_SWITCH=false` and redeploy. If auto-rollback set the in-memory override, redeploy clears it (env wins on fresh process).

---

## 3. Inspect anomaly metrics

- **Health endpoint:** `GET /api/internal/health/v11` (auth required). Returns:
  - `current_exposure_percent`
  - `kill_switch_status` (true = all on V12.2)
  - `anomaly_status`: `ok` | `anomaly` | `throttled` | `rolled_back`
  - `last_auto_adjustment_timestamp` (last throttle/rollback/expansion)
- **Rolling window:** 10-minute window for: first_command_non_dead_end, template_failure_rate, circuit_open_rate, routeExecutionPlan_throw_rate, p95_latency. Auto-throttle when: non_dead_end < 88%, template_failure > 30%, circuit_open > 25%, throw_rate > 2%, p95 > 3000 ms.
- **No org-level data** is exposed in health.

---

## 4. Revert deployment

- Redeploy previous release. No special steps; feature flags and kill switch are env + in-memory.
- If auto-rollback tripped, new deploy starts with env (e.g. kill switch false) unless you set `V12_3_GLOBAL_KILL_SWITCH=true` in that release.

---

## 5. Communicate publicly (if needed)

- Do not reference internal flags, exposure percent, or rollback.
- Use calm, user-facing language (e.g. “We’re making sure everything stays reliable; you might see a short delay.”).
- No technical details (circuit breaker, anomaly, shadow, kill switch).

---

## Auto-throttle and auto-rollback

- **Auto-throttle:** When anomaly is detected, exposure is reduced by 50% (min 1%); event is logged.
- **Auto-rollback:** If anomaly persists 30 minutes, in-memory kill switch is set (all V12.2); rollback event logged. Not exposed publicly.
- **Soft expansion:** If metrics stable 24 hours and shadow divergence ≤ 15%, exposure can increase by +10% (max 100%). Shadow divergence > 15% blocks expansion.

---

## Shadow mode

- While exposure < 100%, 10% of non-exposed org commands are mirrored (no execution). Routing decision (V12.3 would auto-select vs V12.2 picker) is compared; divergence rate is logged.
- If divergence rate > 15%, soft expansion does not increase exposure.
