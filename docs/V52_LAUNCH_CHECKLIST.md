# ExecutionOS V5.2 "Distribution-Optimized" — Launch Checklist

Use this checklist to verify V5.2 distribution and conversion features.

## 1. Demo works

- [ ] Go to `/app/demo`
- [ ] See "Demo mode" label (subtle)
- [ ] See 3 scenario buttons
- [ ] Click a scenario → see approval card
- [ ] Click "Approve" → see "Handling it..." → see AHA banner
- [ ] Click "View verification page" → public page loads
- [ ] No live execution triggered

## 2. First command guided setup works

- [ ] As new org (no connectors/runtime/browser)
- [ ] Type first command
- [ ] See `status: "guided_setup"` response
- [ ] See message: "To complete this, connect one system."
- [ ] See CTA: "Connect billing provider"
- [ ] CTA links to `/org/[id]/integrations`

## 3. AHA banner + share modal works

- [ ] Complete a command successfully
- [ ] See AHA banner with "Copy reference" and "Share link" buttons
- [ ] Click "Share link" → modal opens
- [ ] Modal shows: public link, reference, "Share to Slack", "Share to X", embed snippet
- [ ] Copy buttons work
- [ ] Social share URLs pre-filled correctly

## 4. Public verification loads

- [ ] Click public link from share modal
- [ ] Public page loads at `/public/v/[executionEventId]`
- [ ] See one sentence, pills, stability, copy reference
- [ ] No org_id, no subject fingerprint visible
- [ ] OG meta tags present (check page source)

## 5. Embed badge renders

- [ ] Add embed snippet to test page: `<div data-ref="[id]" data-executionos-badge="verified"></div><script src="/embed.js"></script>`
- [ ] Badge loads and shows status (verified/stable/drift_detected)
- [ ] "Powered by ExecutionOS" link appears
- [ ] No org_id in badge attributes

## 6. Weekly summary visible

- [ ] Go to `/app/operator`
- [ ] See "This week" block (if org has activity)
- [ ] Shows: tasks completed, drifts prevented, stability %
- [ ] No PII in summary

## 7. Upgrade flow works

- [ ] As Free tier, hit limit (e.g., create 2nd goal)
- [ ] See `upgrade_required` approval
- [ ] Click "Approve" → redirects to `/app/settings/billing`
- [ ] Billing page shows current usage and upgrade unlocks

## 8. Metrics logging verified

- [ ] Check `growth_events` table (service_role only)
- [ ] Verify events logged: first_command_attempted, approval_shown, etc.
- [ ] Verify `org_id_hash` only (no raw org_id)
- [ ] Verify no user_id or email

## 9. Timeouts handled

- [ ] Simulate slow command (or timeout)
- [ ] See 408 status with calm error: "Request timed out. Please try again."
- [ ] UI doesn't hang
- [ ] Browser task timeout: 45s
- [ ] Runtime task timeout: 60s

## 10. No public PII

- [ ] Check `/public/v/[id]` page source
- [ ] Verify no `org_id`, `organization_id`, `user_id`, `email`
- [ ] Verify no subject fingerprint in visible text
- [ ] Verify embed badge has `data-ref` only

## Additional checks

- [ ] Landing page (`/public/landing`) loads
- [ ] Landing page copy is calm, no AI buzzwords
- [ ] "Why ExecutionOS" page (`/public/why-executionos`) explains positioning
- [ ] Authority upgrade nudge shows inline (Free tier, ≥3 same action_family)
- [ ] Demo mode clearly labeled but subtle

Total time: ~10 minutes. All boxes checked = V5.2 ready for distribution.
