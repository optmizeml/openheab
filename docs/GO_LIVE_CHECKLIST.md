# Go-Live Checklist

Pre-launch verification before mass public release.

## KNOWN ISSUES = 0

Before marking ready for launch, confirm:

- No open “wrong task” or “stale context” bugs from Bug Bash exports.
- Router regression dataset in `tests/routing/user-reported-regressions.test.ts` is up to date; all tests pass.
- Intent envelope validation (400/409) and router-consistency checks are enabled in production.

**No proof = no launch.** For investor-safe launch, proof pack must contain gmail + calendar + billing anchors. Set env (see below) and run staging cert before `npm run launch:prod`.

## Required env (staging cert + proof)

- `NEXT_PUBLIC_APP_URL` — Production app URL (required for launch; deploy fails without it).
- `REAL_TEST_EMAIL_TO` — Allowlisted test inbox for staging cert.
- `REAL_TEST_CALENDAR_ID` — Google Calendar ID for staging cert.
- `REAL_TEST_GOOGLE_REFRESH_TOKEN` — Google OAuth refresh token (with `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`) for real Gmail/Calendar anchors.
- `STRIPE_SECRET_KEY` (sk_test_…) — For billing anchor in staging cert.

## 1. Staging certification

Run real-services E2E against staging (safe test inbox, test calendar, Stripe test mode):

```bash
REAL_SERVICES=1 npm run test:real-services -- --target=staging
```

- Sends one real email to safe test inbox **or** creates a draft if send not approved
- Creates one calendar event
- Records one billing/credits usage event (Stripe test mode)
- Outputs proof anchors (messageId, eventId, stripeEventId) into `REAL_EXECUTION_REPORT.staging.md`

## 2. Proof pack export

```bash
npm run proof:pack
```

- Creates `PROOF_PACK.md` with anchors and readable summary
- Uses `REAL_EXECUTION_REPORT.staging.md` or `.prod.md` if present

## 3. Smoke

```bash
npm run smoke:prod
```

- Validates auth guards and readiness endpoints

## 4. Kill switch drill

1. Start a goal execution (e.g. from /app).
2. Click **Stop All** (global kill).
3. Confirm execution stops within &lt;2s and run status is paused.
4. Optionally call `POST /api/execution/global-kill` and confirm 200 and stopped count.

## 5. Investor demo script

1. Open `/onboarding/simple`.
2. Pick a starter goal or type a short task.
3. Submit; confirm “Handling” / “Done” flow and receipt or proof link.
4. If CAPTCHA/2FA appears: confirm “Needs you” panel and **Continue** resume.
5. Show proof pack: `PROOF_PACK.md` or share proof page.

## 6. Skill Studio & identity

- **Skill Studio** (`/builder`): Record recipe from successful run, edit steps, test replay, publish. Uses `skill_recipes` + `marketplace_packs`.
- **Marketplace** (`/marketplace`): Browse/install packs. Uses `pack_installations`.
- **Identity**: When multiple identities match (e.g. work/personal Google), "choose account" UX required. Permissions bind to identity (090_universal_permission_engine).

Verify: `scripts/verify-prod-env.ts` checks recommended migrations 090, 040, 091.

## 6b. How to verify proof anchors

After staging cert or real execution, confirm anchors in `PROOF_PACK.md` or share proof page:

- **Gmail**: Open Gmail → search by message ID (if present) or check Sent folder for the test email at the time in the receipt. Anchor type: `messageId` or `threadId`.
- **Calendar**: Open Google Calendar → find the event in the date/time window from the receipt. Anchor type: `eventId` or `calendarEventId`; optional `htmlLink` opens the event.
- **Billing**: In Stripe Dashboard (test mode) → Payments or Customers → find the charge/customer by ID from the receipt. Anchor type: `stripeEventId` or `creditsLedgerEntryId`.

Trace export (Export trace) includes step_contract and proof payloads; no secrets (tokens/passwords redacted).

## 6b2. Personalization + Distribution smoke

- **Profile:** Complete `/setup/profile` in <60s → redirect to `/app?firstTask=true` → "Profile applied" banner + collapsible "Your operating profile" (POS Brief).
- **Public artifacts safety smoke:** COMPLETED run → Share → Create link → open in incognito. Confirm no Bearer, sk_, whsec_, refresh_token, access_token, supabase, or email in payload. Payload size ≤30kb.
- **Share:** COMPLETED run → Share (secondary action) → modal with Receipt/Brief/Before-After picker → Create link → Copy link / Share. Open link in incognito → no secrets in payload.
- **Delegation abuse smoke:** Non-owner cannot approve/decline (403). Declined intake cannot be approved (409). Approved intake cannot be declined (409). Second approve returns same goalId/runId.
- **Delegation:** Settings → Delegation Link → Get link → share `/assign/[slug]` → non-user submits → appears in Delegated requests → Approve & Execute → run executes (never auto-executes without approval).
- **Rate limit smoke (expect 429 after N):** Hit POST /api/artifacts or /api/delegation/intake repeatedly until 429. Confirm Retry-After header and calm error copy.
- **Strict proof:** User with `default_proof_level=strict` → browser run requires url+screenshot+dom anchors.

## 6c. Monetization smoke

- **Pricing:** Open `/pricing`; confirm Free / Pro / Elite with clear limits; **Start trial** (Pro) and **Upgrade** (Elite) CTAs present.
- **Checkout:** Click **Start trial** (Pro); must redirect to Stripe Checkout (auth required). Use test card `4242 4242 4242 4242`; complete flow; confirm redirect back and plan/status in Account.
- **Billing portal:** Account → **Manage billing** opens Stripe Billing Portal (auth required).
- **Webhook:** In Stripe Dashboard send test `customer.subscription.updated`; confirm 200 and `user_subscriptions` updated (see `docs/BILLING_VERIFICATION.md`).
- **Gate:** As free user, trigger a browser or connector run; must pause with “You’ve hit your limit” and **Upgrade** / **Not now** (no step executed).

## 7. CI green

Before deploy:

```bash
npm run build
npm run typecheck
npm run lint
npm run test:gate
npm run test:ci:core
```

All must pass.

## 8. Launch deploy

**Production (investor-safe):**
```bash
npm run launch:prod
```
Requires `NEXT_PUBLIC_APP_URL`. Runs verify → gate → ci core → deploy → smoke → proof pack (LAUNCH_REQUIRE_PROOF=1). Writes **LAUNCH_OK.md** only when all pass. No proof = no launch (unless `LAUNCH_REQUIRE_PROOF=0`).

**Staging (full cert + anchors):**
```bash
npm run launch:staging
```
Deploys preview, runs real-services cert, proof pack, smoke. Writes **STAGING_OK.md** when all pass.

---

**Note:** Real-services tests are **not** in CI core. Run them only when `REAL_SERVICES=1` and with appropriate staging/prod credentials.
