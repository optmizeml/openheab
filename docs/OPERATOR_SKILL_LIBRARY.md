# Operator Skill Library (OSL)

The Operator Skill Library turns **repeated successful executions** into **deterministic, reusable playbooks** (skills) that can be invoked by Autopilot, the repair orchestrator, the sidecar panel, and the runtime node. This is **not** an LLM doing free-form actions—it is a **protocol-safe skill registry, compiler, and runner** that outputs `ExecutionPlan`s.

## What a skill is

A **skill** is a deterministic playbook:

- **Subject** — `subject_type` and a placeholder for `subject_fingerprint`
- **Trigger / desired state** — e.g. `trigger_state: "intent_pending"`, `desired_state: "completed"` (or `"maintain_session"`, etc.)
- **Steps** — an ordered list of `(actionKey, payload)` where `payload` may contain only **allowed placeholders** (no free text, no PII, no secrets):
  - `{{subjectFingerprint}}`, `{{executionEventId}}`, `{{verifyUrl}}`, `{{receiptHash}}`, `{{closureBlockCompact}}`, `{{connectionId}}`, `{{deviceId}}`
- **Preferred planes** — e.g. `["connectors", "sidecar", "runtime_node"]`
- **Allowed action keys** — every step’s `actionKey` must be in this list (and in execution scopes when run)

Skills are **replay-safe** and **idempotent**: same inputs → same plan. They never store secrets or page content.

## How skills are learned

The **skill compiler** (cron: `POST /api/cron/skill-compile`) derives skills from successful runs:

- **Source**: `execution_runs` (status = `succeeded`) + `execution_run_steps`, over a sliding window (e.g. 30 days).
- **Grouping**: By `(organization_id, subject_type, plane, action_key_sequence)`.
- **Promotion**: Create or update an `operator_skill` when:
  - **Samples** ≥ 5 for that sequence
  - **Success rate** (for that sequence) ≥ 0.9
- **Template**: Steps are built from the action-key sequence; payloads use only the allowed placeholders above. No PII, amounts, names, or page content.
- **Versioning**: Version is bumped when the template hash (canonical form) changes.

So the system “learns” a skill when the same sequence of actions succeeds repeatedly for the same subject type and plane.

## Why it’s safe

- **No execution by the library** — OSL only produces plans. Execution is still done by the existing router (connectors / sidecar / runtime_node) with the same idempotency and scopes.
- **No secrets or PII in templates** — Only the fixed set of placeholders above. Guardian check `skill_safety` fails **critical** if any template contains a non-allowed placeholder.
- **Protocol gates** — Skills are never used when:
  - `assumed=true` or `reliance=must_rely` or `finality=irreversible` (plan engine returns `plane: none`; autopilot/repair already skip those).
  - Guardian is **halted** or **unsafe** (skills disabled; compiler cron skipped).
  - **Degraded** — only non-destructive steps (e.g. `comment`, `note`, `message`, `attach_reference`, `repair_drift`) are emitted from skills.
- **Scopes** — The **picker** only returns skills whose `allowed_action_keys` are all permitted by the current execution scopes; routing still enforces scope and plane allowlists.
- **Guardian** — `checkSkillSafety()`:
  - **Fatal** if a skill run **succeeded** for an execution event that had `must_rely` or `irreversible`.
  - **Critical** if any skill template contains non-allowed placeholders.

So execution stays within the same safety and scope rules as non-skill execution.

## How it makes execution feel “automatic”

- **Autopilot** tries `pickSkill(triggerState: 'intent_pending', desiredState: intent.desired_state)` first. If a skill is chosen, it **instantiates** the plan (fill placeholders), **routes** it (same path as plan-engine), and records a feed event: *“Using learned skill: {skill.name}”*. If no skill or routing fails, it falls back to the normal plan-engine.
- **Repair orchestrator** tries `pickSkill(triggerState: 'repair_drift', desiredState: 'completed')` before building a plan from the plan-engine; if a skill matches and instantiation succeeds, it uses that plan.
- **Skill runs** are recorded (`skill_runs`) with statuses: `planned` → `enqueued` → `succeeded` / `failed` / `skipped_by_contract` / `blocked_by_scope`, so the system can explain why a skill was used and whether it succeeded.
- **Feed** — When a skill is used: *“Using learned skill: {name}”* (info). When a skill path fails and we fall back: *“Skill failed; falling back to safe plan.”* (info).

So once a pattern has been seen enough times, the system prefers the learned skill and execution feels more automatic, while remaining explainable and reversible at the decision layer (feed undo window still applies at enqueue).

## Disabling or resetting skills

- **Guardian** — When the guardian is **halted** or **unsafe**, the skill compiler cron does not run, and Autopilot/repair do not use skills (they fall back to the normal plan-engine). So “disable” at the protocol level by putting the guardian in a safe-but-no-skill state if needed.
- **Scopes** — Removing scope bindings for the actions used by a skill effectively prevents that skill from being chosen (picker requires all `allowed_action_keys` to be allowed by scopes).
- **Admin-only endpoint** (optional) — You can add an internal or admin-only API that deletes or disables rows in `operator_skills` for an org (e.g. “reset skills for this org”). The current implementation does not include this; it can be added when required.

## Summary

- **What**: Deterministic playbooks (skills) learned from successful runs; invoked by Autopilot, repair, sidecar, runtime.
- **How learned**: Compiler groups successful run sequences; promotes to skills when samples ≥ 5 and success rate ≥ 0.9; templates use only allowed placeholders.
- **Why safe**: No secrets/PII in templates; protocol gates (assumed/must_rely/irreversible); scopes and guardian; degraded = non-destructive only; guardian checks for forbidden execution and invalid placeholders.
- **Result**: Execution feels more automatic and “learned” while staying within the same protocol and scope rules; skill runs and feed keep behavior transparent and reversible.
