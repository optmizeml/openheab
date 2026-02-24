# Investor Demo — ExecuteOS

**No proof = no launch.** Do not claim the app “works” without proof anchors. This doc and the go-live checklist enforce that.

## Exact env vars required

### Production launch (`npm run launch:prod`)

| Var | Required | Notes |
|-----|----------|--------|
| `NEXT_PUBLIC_APP_URL` | Yes | Production URL. Launch fails if missing. |
| All vars from `verify-prod-env` | Yes | Supabase, Stripe, Google, etc. |

### Staging certification (for proof anchors)

| Var | Required for anchors | Notes |
|-----|----------------------|--------|
| `REAL_TEST_EMAIL_TO` | Yes | Allowlisted test inbox. |
| `REAL_TEST_CALENDAR_ID` | Yes | Google Calendar ID. |
| `REAL_TEST_GOOGLE_REFRESH_TOKEN` | Yes (for Gmail/Calendar) | With `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`. |
| `STRIPE_SECRET_KEY` (sk_test) | For billing anchor | Used by staging cert for stripeEventId or creditsLedgerEntryId. |

Without these, `REAL_SERVICES=1 npm run test:real-services -- --target=staging` will not produce the required anchors and `npm run launch:prod` will fail when `LAUNCH_REQUIRE_PROOF=1` (default).

## What to do right now (in order)

1. **Generate real proof on staging** — run `npm run launch:staging` with the staging env vars below. You want: `STAGING_OK.md`, `REAL_EXECUTION_REPORT.staging.md`, `PROOF_PACK.md`. Do not skip; this is your “it actually executed” evidence.
2. **Launch production** — once staging proof exists, set `NEXT_PUBLIC_APP_URL` to prod and run `npm run launch:prod`. You get `LAUNCH_OK.md` = deploy receipt.
3. **Record the demo** — follow the exact demo order below; screen record.
4. **Put it in front of real users** — then watch where they hesitate, where they don’t click Continue, which first task converts.

---

## Exact demo order (screen record this)

Open a **fresh account** → start recording → do this in order:

1. Click **one onboarding chip** (auto-run).
2. Show it **executing live**.
3. Hit a **“Waiting on you”** step → click **Continue**.
4. **Finish** execution.
5. Open **Proof**.
6. **Copy share link**.
7. Open the link in **incognito** (proof is public).

**Do not talk about:** AI models, architecture.  
**Only say:**

> “You tell it what you want done. If it needs you, it pauses. Then it finishes and proves it happened.”

That’s the entire story.

---

## Browser task demo (investor-safe “real execution”)

For a **browser task** that triggers introspection and completes with proof:

1. **Pair browser** (Settings → Connectors → Browser) if not already.
2. **Create a goal** that requires a browser step (e.g. “Open example.com and click the first link”).
3. **Approve** the plan when prompted.
4. When you see **“Open the page in your paired browser”** (introspection_pending):
   - Open that URL in the paired browser tab.
   - Wait for the system to detect the page (introspection fulfilled).
   - Click **Continue**.
5. Execution finishes; you see **receipt + proof strip** (URL, screenshot/DOM).
6. **Share**: use the share link; open in incognito to show proof is public.
7. If it **pauses** (e.g. selector not found): the UI shows **recovery steps** (not raw errors); click **Retry** or complete the step manually and **Continue**.

This demo shows: **contract** (step preconditions + required proof), **proof anchors**, **share link**, and **recovery steps** when something pauses — so the investor sees “real execution” and “premium” failure handling.

---

## Demo script (reference)

1. Open `/onboarding/simple`.
2. Pick a starter goal or type a short task; submit.
3. Confirm “Handling” → “Done” (or “Waiting on you” → Continue → Done).
4. Show receipt / proof link.
5. Show **Proof pack**: `PROOF_PACK.md` with gmail + calendar + billing anchors.
6. Optional: Trace for active run at `/goals/[id]/trace`; export debug bundle (no secrets).

## No proof = no launch

- `LAUNCH_REQUIRE_PROOF=1` (default) means proof pack must contain:
  - Gmail (message or draft ID)
  - Calendar event ID
  - Billing anchor (Stripe event ID or credits/usage ID)
- To deploy without proof (e.g. first deploy): `LAUNCH_REQUIRE_PROOF=0 npm run launch:prod` (not recommended for investor launch).

**Staging (`npm run launch:staging`) fails if:**
- Proof pack has no proof anchors (see above).
- Step-contract / trace contract tests fail (engine emits `step_contract` for browser steps; trace API returns `lastStepContract` with no secrets).
- Introspection request flow is broken (DB-backed introspection requests; see `tests/browser/introspection-request-durable.test.ts`).

---

## After launch (first 24 hours)

Your job is not coding. It is **watching**:

- Where users hesitate  
- Where they don’t click Continue  
- Which first task converts  

That data determines the next features — not guesses.
