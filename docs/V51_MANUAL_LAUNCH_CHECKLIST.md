# ExecutionOS V5.1 "Mass-Ready Operator" — Manual Launch Checklist (5 minutes)

Use this checklist to verify the end-to-end V5.1 flow.

## 1. Create command → see approval

- [ ] Go to `/app/operator`
- [ ] Type a command that requires approval (e.g., "Fix my billing access issue")
- [ ] Submit
- [ ] See redirect to `/approvals` OR see approval card inline
- [ ] Approval card shows: summary ≤80 chars (bold), why ≤120, next ≤120, "Approve" / "Not now"

## 2. Approve → see execution

- [ ] Click "Approve" on an approval card
- [ ] See execution proceed (status updates to "executing" or "completed")
- [ ] If Growth+ tier and destructive_step/confirm_once: see "Operator now handles this automatically" message

## 3. See AHA banner

- [ ] After command completes successfully
- [ ] See "All systems agree on outcome." banner
- [ ] See "Copy reference" button (copies `executionos://ref/[executionEventId]`)
- [ ] See "Share link" button (links to `/public/v/[executionEventId]`)

## 4. Click Share → public verification page works

- [ ] Click "Share link" from AHA banner
- [ ] Public page loads at `/public/v/[executionEventId]`
- [ ] See one sentence statement
- [ ] See drift pill, policy pill, reliance pill
- [ ] See stability % and "Valid for 60s"
- [ ] See "Copy reference" button
- [ ] See infrastructure version
- [ ] See footer "Verified by ExecutionOS."
- [ ] No org_id, no subject fingerprint, no internal IDs visible
- [ ] Share preview works (OG tags: title "Operational outcome verified", description = statement)

## 5. Try dev task → confirm_once required

- [ ] Type: "Fix the failing tests and push a PR"
- [ ] If runtime node not installed: see "Runtime node not installed" block
- [ ] If runtime node installed: see approval required (confirm_once)
- [ ] Approval shows dev workspace microcopy

## 6. Approve → PR created

- [ ] Approve dev task
- [ ] See execution proceed
- [ ] See test run (if applicable)
- [ ] See PR creation step (stub OK)

## 7. Over limit → upgrade approval appears

- [ ] As Free tier, create 2nd active goal
- [ ] See `upgrade_required` approval
- [ ] Approval microcopy: "Limit reached." / "Upgrade to continue handling automatically."
- [ ] Clicking approve redirects to `/app/settings/billing`

## 8. Browser login required → resume flow works

- [ ] Trigger browser task that requires login
- [ ] See `needs_user_action` status
- [ ] See `resume_url` and `handoff_code` in response
- [ ] Resume URL format: `/app/operator/resume?code=[12-char-code]`
- [ ] Handoff code is short (≤12 chars) and shareable

## Verification points

- ✅ No step payloads in API responses
- ✅ No plan leakage in UI
- ✅ No org_id in public endpoints
- ✅ Calm copy, no AI hype
- ✅ Authority compression only for Growth+ tier
- ✅ Browser domain allowlist enforced (step limit max 15)
- ✅ Password fields never exposed
- ✅ Dev workspace requires runtime node + repo detection

Total time: ~5 minutes. All boxes checked = V5.1 ready for mass launch.
