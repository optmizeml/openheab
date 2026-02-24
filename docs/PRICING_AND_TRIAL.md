# Pricing and Trial

**Authority:** `docs/SYSTEM_CONSTITUTION.md` is canonical. Monetization does not weaken proof, intent lock, or approval gates.

---

## Tiers

| Tier     | Credits (month) | Executions/day | Content | Browser | Connectors |
|----------|-----------------|----------------|---------|---------|------------|
| **Free** | 100             | 5              | Yes     | No      | No         |
| **Pro**  | 1,000           | 50             | Yes     | Yes     | Yes        |
| **Elite**| 10,000          | High           | Yes     | Yes     | Yes        |

- **Free:** Content-only execution (drafts, research, recommend). Browser runs and connector sends (email, calendar, etc.) require upgrade.
- **Pro:** Full automation: content, browser, connectors. 7-day trial available.
- **Elite:** Higher limits; team features (shared proof, admin) as configured.

---

## Trial

- **7-day trial** on Pro/Elite when subscribing via Stripe Checkout.
- Card required at signup; first charge after trial ends.
- Trial does **not** allow irreversible actions without approval (existing approval and proof rules unchanged).
- Trial users have same intent lock and proof requirements as paid users.

---

## Non‑negotiables (unchanged)

- **Approvals still required** for high-risk or user-configured steps.
- **Proof still required** for completion; no simulated success.
- **No silent execution** — user sees intent receipt, plan preview or clarification, and execution state.
- **Pause rules** (CONSTITUTION): only AUTHENTICATION | CONFIRMATION | UNSOLVABLE_PAGE. Upgrade-required pause uses CONFIRMATION with a single CTA: "Upgrade".

---

## Cost per action (credits)

- **Content draft / research / recommend:** low (1–2 credits).
- **Browser run:** higher (15 credits).
- **Connector send (email, calendar, etc.):** 5–20 depending on action.

Enforcement is server-side only; no client trust. Run is blocked **before** any step executes if the user is over limit or on Free and attempting browser/connector.

---

## Upgrade flow

When the user hits a limit:

- State: **WAITING_ON_USER** (existing).
- Message: "You've hit your limit. Upgrade to continue."
- Primary CTA: **Upgrade** (opens pricing or checkout).
- Secondary CTA: **Not now** (returns to idle).

---

## Plan mapping

- **`lib/billing/plan-entitlements.ts`:** Single source of truth for `PlanId` (FREE | PRO | ELITE), entitlements (creditsPerMonth, runsPerDay, allowBrowser, allowConnectors, trialEligible), and Stripe price mapping.
- **Env:** `STRIPE_PRICE_PRO` or `STRIPE_PRO_PRICE_ID` (Pro); `STRIPE_PRICE_ELITE` or `STRIPE_ELITE_PRICE_ID` (Elite). Checkout and webhook use server-side mapping only.

See `docs/LAUNCH_MONETIZATION_CHECKLIST.md` and `docs/BILLING_VERIFICATION.md` for env vars and verification steps.
