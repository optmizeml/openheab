# Launch Readiness: What Needs to Be Done for 100% Launch

This document summarizes **blockers**, **pre-launch checks**, and **post-launch setup** so ExecuteOS can ship with confidence.

---

## Critical blockers (must fix before launch)

### 1. TypeScript: zero errors (CI currently fails)

**Status:** `npm run typecheck` fails with **~100+ errors**, almost all in **test files**.  
**Impact:** `scripts/ship-gate.ts` runs typecheck, so **CI will fail** on every PR/push. You cannot merge or deploy with a green gate until this is fixed.

**Error categories:**

| Category | Where | Fix |
|----------|--------|-----|
| **Test globals** | `tests/assist/no-cookies-at-import.test.ts`, `tests/build/shard-runner-contract.test.ts` | Add `"types": ["vitest/globals"]` to `tsconfig.json` and ensure Vitest types are used, or add `/// <reference types="vitest" />` / use `import { describe, it, expect } from 'vitest'` in those files. |
| **Wrong enum literals** | Many tests use `reliance: "none"`, `finality: "reversible"`, `authority_stage: "settled"` | Use correct types: `RelianceLevel` = `'advisory' \| 'safe_to_rely' \| 'must_rely'` (from `lib/reliance/reliance-engine`); `SettlementFinality` = `'soft' \| 'firm' \| 'irreversible'`; `AuthorityStage` = `'advisory' \| 'blocking' \| 'native'`. Replace `"none"` → `"advisory"`, `"reversible"` → `"irreversible"`, `"settled"` → `"native"` (or correct stage). |
| **Missing await** | Tests treat `planEngine(...)` etc. as sync; it returns `Promise<PlanEngineOutput>` | Add `await` and make test callbacks `async` where plan/engine calls are used. |
| **UIModel.recoveryOptions** | `lib/executeos/ui-model.test.ts` | Either add `recoveryOptions` to the `UIModel` type in the implementation or remove assertions from the test. |
| **Duplicate identifier** | `tests/coordination/multi-org-delay.test.ts` – `SupabaseClient` | Remove duplicate declaration. |
| **CreateViolationInput / OperationalState** | Enforcement and execution tests | Align test mocks with current `CreateViolationInput` and `OperationalState` shapes (no `subject`, use `subjectType`/`subjectFingerprint`; no `performedAction` if type doesn’t allow it). |

**Fast path (unblock CI quickly):**  
Exclude `tests/` from `tsconfig.json` so `npm run typecheck` only checks app/lib. Then add a separate script (e.g. `npm run typecheck:tests`) that uses a tsconfig that includes tests and has Vitest types, and fix test types over time.

**Proper path:**  
Fix the test types and keep a single typecheck that includes tests so regressions are caught.

---

### 2. Secrets in repository (security)

**Status:** **Real API keys and secrets are committed** in multiple files.  
**Impact:** Anyone with repo access (or if the repo is ever public) can see production Stripe, Supabase, Google, and OpenAI keys. This is a **launch blocker** from a security/compliance perspective.

**Files that contain real secrets (rotate keys and remove values from repo):**

- `VERCEL_ENV_VARS.txt` – full production env with secrets  
- `docs/FINAL_DEPLOYMENT_GUIDE.md` – Stripe, Google, Supabase, OpenAI  
- `docs/QUICK_LAUNCH_GUIDE.md`  
- `docs/READY_TO_DEPLOY.md`  
- `DEPLOYMENT_KEYS.md`  
- `STRIPE_KEYS_CONFIGURED.md`  
- `STRIPE_QUICK_SETUP.md`  
- `ADD_STRIPE_KEY.md`  
- `PRODUCTION_CONFIG.md`  
- `GOOGLE_OAUTH_READY.md`  
- `WEBHOOK_SECRETS.md`  
- `WEBHOOK_SECRETS_PLAN_CAPS.md`  
- `DEPLOY_NOW.md`  
- `DEPLOY_INSTRUCTIONS.md`  
- (and any other docs that paste real `sk_live_`, `whsec_`, `GOCSPX-`, `sk-svcacct-` values)

**What to do:**

1. **Rotate every committed secret** (Stripe live key and webhook secret, Supabase service role, OpenAI key, Google client secret, etc.) in the respective dashboards.  
2. **Remove or redact** real values from the repo: use placeholders like `sk_live_xxxxx`, `whsec_xxxxx`, `GOCSPX-xxxxx`, `SUPABASE_SERVICE_ROLE_KEY=<from Supabase dashboard>`.  
3. **Do not commit** `.env`, `.env.local`, or `VERCEL_ENV_VARS.txt` with real values. Keep a `.env.example` with placeholder keys only (see below).  
4. Add `VERCEL_ENV_VARS.txt` to `.gitignore` if it’s meant to hold real values for local/deploy use only.

---

### 3. Root `.env.example` (README and onboarding)

**Status:** README says “See `.env.example` for required variables” but there is **no `.env.example`** at project root (only in `packages/mirror-worker/`).  
**Impact:** New devs and deploy docs don’t have a single reference for required/optional env vars.

**What to do:**  
Add a root `.env.example` listing all variables from `lib/validation/env-validator.ts` plus CRON_SECRET, Stripe, and any other required/optional vars used in production, with placeholder values and short comments. Created in this repo as part of launch prep.

---

## Pre-launch verification (run before you launch)

Use your existing checklists; this ties them together.

1. **Go/No-Go checklist**  
   - Work through **`LAUNCH_GO_NO_GO_CHECKLIST.md`** item by item.  
   - Confirm: healthz, smoke (E2E), no auth loops, no silent states, STOP ALL, integration degradation, TypeScript 0 errors, lint clean, build passes, deliverables docs, full E2E flow.

2. **Local smoke**  
   - `npm run dev` → open `/`, `/demo`, `/auth/login`, `/app` (after login).  
   - Hit `GET /api/healthz` – expect 200 and `"status":"ok"` (or documented degraded shape).  
   - Follow **`TEST_BEFORE_DEPLOY.md`** so key flows work locally before deploy.

3. **CI**  
   - After fixing typecheck (and optionally lint): run **`npm run ship:gate`** (or your CI equivalent).  
   - Ensure: lint, typecheck, build, test:gate (and in CI, test:ci:core + E2E) all pass.

4. **Deliverables docs**  
   - Confirm these exist and are up to date:  
     `BETA_ONBOARDING_FLOW.md`, `PROOF_ASSETS.md`, `LAUNCH_GO_NO_GO_CHECKLIST.md`, `FINAL_CHAT_COPY.md`, `DEFAULTS_AND_SAFETY_LOCK.md`, `REAL_USER_SIMULATION_REPORT.md`.

5. **Cron (post-deploy)**  
   - From **`docs/POST_LAUNCH_CHECKLIST.md`**: configure cron for `GET /api/cron/orchestrator` (and any other crons in `vercel.json`) with `CRON_SECRET` and correct `APP_URL`/`NEXT_PUBLIC_APP_URL`.  
   - Current crons in `vercel.json`: daily-plan, rebalance, poll-replies, recurring-goals, watchdog, monitors, coverage-discovery, obligation-checks.

6. **Stripe & Google**  
   - Stripe: production webhook endpoint pointing to your production URL; webhook secret in env only (no real value in repo).  
   - Google OAuth: production redirect URI for your production domain.

---

## Already in good shape

- **Build:** `npm run build` passes.  
- **Lint:** `npm run lint` passes.  
- **Health:** `app/api/healthz/route.ts` exists and runs fast checks with a 2s timeout.  
- **Docs:** Beta readiness, health checks, env/db validation, deployment guides, and post-launch checklist exist.  
- **Launch checklist:** Go/No-Go and deliverables list are defined; only execution and TypeScript/secrets blockers remain.

---

## Summary: “Perfect and work 100%” before launch

| # | Action | Owner |
|---|--------|--------|
| 1 | Fix TypeScript (all errors 0) – either fix test types or exclude tests and add typed test check later | Dev |
| 2 | Rotate all committed secrets; remove/redact secrets from repo; add root `.env.example`; ignore `VERCEL_ENV_VARS.txt` if it holds real values | Dev / Ops |
| 3 | Run through `LAUNCH_GO_NO_GO_CHECKLIST.md` and `TEST_BEFORE_DEPLOY.md` | QA / Dev |
| 4 | Ensure CI (ship gate) is green: lint, typecheck, build, test:gate (and E2E in CI) | Dev |
| 5 | Configure cron and production Stripe/Google per `docs/POST_LAUNCH_CHECKLIST.md` and deployment docs | Ops |

Once (1) and (2) are done and (3)–(5) are verified, the project is in a state where it can **work 100% well** and be launched with confidence.
