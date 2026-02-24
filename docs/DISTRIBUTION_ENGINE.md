# Distribution Engine

Word-of-mouth that feels natural. Shareable artifacts and delegation links. No gamification, no memes, no spammy copy.

## Public vs Private

**Public:** Artifact creation (POST /api/artifacts) requires auth. Public pages (/r/outcome/[id], /r/brief/[id], /r/before-after/[id]) are readable by anyone with the link. Delegation intake (POST /api/delegation/intake) is public; anyone can submit.

**Private:** Delegation approve/decline, profile updates, and artifact creation require authenticated owner. Only the link owner can approve or decline intakes.

## Rate Limits

| Scope | Limit | Window |
|-------|-------|--------|
| artifacts | 30 | 1 hour |
| delegation_intake | 10 | 1 hour |
| delegation_approve | 20 | 1 hour |
| profile | 60 | 1 hour |

Per IP (hashed) and per user where applicable. 429 response with Retry-After when exceeded.

## Shareable Outcome Artifacts

Every completed responsibility can optionally produce a shareable artifact.

### Artifact Types

1. **Receipt Card** — Handled. What happened (1–3 bullets). Proof summary. Next step.
2. **Operating Brief** — POS Brief (shareable version without personal details)
3. **Before/After** — Input summary, output preview, "Handled by ExecuteOS"

### Where It Appears

In COMPLETED state: "Share" as secondary action (never primary). Clicking opens a modal with:
- Artifact picker (Receipt / Brief / Before-After)
- Preview
- Copy link / Share (native)

No auto-sharing. No prompts. Adult.

### Public URLs

- `/r/outcome/[id]` — Receipt
- `/r/brief/[id]` — Operating Brief
- `/r/before-after/[id]` — Before/After

### Redaction Contract

Payloads are sanitized before storage:

- **Allowlist:** Only safe fields per type (headline, what_happened, proof_summary, next_step for receipt; content for brief; input_summary, output_preview for before_after). Unknown keys are dropped.
- **Denylist:** Keys containing token, secret, apiKey, authorization, cookie, bearer, refresh, password, supabase, whsec, sk_ are stripped. Values matching Bearer tokens, sk_, whsec_, emails, phones are redacted.
- **Proof anchors:** URL and screenshot references allowed; DOM and base64 blobs dropped.
- **Size:** Payload capped at 30kb; strings truncated to 400 chars.

## Delegation Link v2

A delegation link lets someone assign you a responsibility **without needing your login**.

### Flow

1. User gets link via Settings → Delegation Link → "Get link"
2. Non-user visits `/assign/[slug]`
3. Submits: What do you want handled? (optional: name, email, context)
4. Creates `delegation_intakes` with status `pending` — **no goal or run created**
5. Owner sees in Settings → Delegated requests
6. Approve & Execute → creates goal, runs execution (APPROVAL_REQUIRED — never auto-executes)
7. Decline → marks declined

### Approval Invariants

- **Ownership:** Only the link owner (assignee) can approve or decline. Non-owner receives 403.
- **Status machine:** pending → approved | declined. Terminal states are immutable.
- **Idempotent approve:** Second approve returns existing goalId/runId.
- **Declined terminal:** Declined intakes cannot be approved (409).
- **Approved terminal:** Approved intakes cannot be declined (409).

### Tables

- `delegation_links` — user_id, slug, enabled
- `delegation_intakes` — link_id, responsibility_text, requester_name, requester_email, context, status (pending/approved/declined), approved_at, declined_at, goal_id, run_id

### APIs

- `POST /api/delegation/intake` — Public submit (creates pending; no execution)
- `POST /api/delegation/link` — Auth: get/create link
- `GET /api/delegation/intakes` — Auth: list intakes
- `POST /api/delegation/intakes/[id]/approve` — Auth: approve and run (idempotent)
- `POST /api/delegation/intakes/[id]/decline` — Auth: decline (idempotent; 409 if already approved)

## Powered by ExecuteOS

Public artifact pages and delegation intake page include a subtle "Powered by ExecuteOS" footer linking to `/onboarding/simple`.

## Manual QA

1. New user completes profile in <60s → sees POS Brief → runs a task
2. Completed run → Share modal → create receipt artifact → open in incognito (no secrets)
3. Delegation link → public submit → appears as APPROVAL_REQUIRED → approve → run executes → receipt share works
4. Strict proof user → browser run requires url+screenshot+dom
5. FREE plan user → upgrade_required works and success page unlocks immediately
