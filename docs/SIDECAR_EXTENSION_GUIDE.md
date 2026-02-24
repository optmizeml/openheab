# Sidecar Extension Guide

ExecutionOS Sidecar: MV3 Chrome/Edge/Firefox extension. Pair screen, Autopilot console, subject binding, tab context hash, manual login loop. Cross-browser compatible with fallback for Firefox. No marketing; operational only. Device token in `chrome.storage.local` only; no credentials in DOM.

## Installing

1. Copy or build from `packages/sidecar-extension/`.
2. Chrome → `chrome://extensions` → **Developer mode** → **Load unpacked** → select the extension folder.
3. Click the extension icon to open the **side panel**.

## Pairing (first-run)

### Seamless Pairing (Solo Users)

When no device token is stored, the panel shows the **Pair** screen:

- **Pair** — Click to pair automatically. Extension detects active browser session, requests pairing session (`POST /api/public/pair/session`), claims session (`POST /api/public/pair/claim`), registers device. No manual token entry.

On success, device token and `orgId` are stored in `chrome.storage.local` and the panel switches to the main console. On error:

- 401 (not logged in) → Opens `/public/install?pair=1` automatically.
- 429 (rate limited) → "Try again later."
- 410 (session expired) → Automatically retries once.
- 409 (session already claimed) → Opens install page.

**Security:** Pairing requires authenticated session cookie. Token TTL: 60 seconds, single-use, device-scoped. Never exposed in UI.

### Legacy Pairing (Org Members)

For organization members using pairing tokens:

- **Pairing token** — Paste a token from your workspace (e.g. Org → Integrations → Sidecar or onboarding pairing-token flow).
- **Device label** — Optional, max 32 characters (default: "Chrome Sidecar").
- **Pair** — Sends `POST /api/sidecar/device/register` with `pairing_token`, `device_label`, and a stable `deviceId`.

Token TTL is short (e.g. 10 min). Use `POST /api/sidecar/device/refresh` (with auth) or re-pair to get a new token.

## Autopilot console (main panel)

After pairing, the panel shows:

### 1) Connection status

- Paired org/device (short ids), last SSE connected time. If backend sends guardian mode in the stream, it can be shown.
- If SSE returns 401: "Device token invalid or rotated. Re-pair or refresh."
- Kill switch banner: Shows "Execution paused by system safety" when global or org kill switch is active.

### 2) Guided Recovery States

When execution is blocked, the panel shows recovery guidance:

- **Missing scopes**: "Enable safe execution" button → calls `/api/org/[id]/execution/settings/scopes` to enable non-destructive scopes.
- **Needs reauth connector**: "Open Integrations" button → opens `/org/[id]/integrations`.
- **Rotated token**: "Reconnect" button → re-initiates seamless pairing.
- **Guardian not normal**: Banner shows guardian mode; destructive buttons hidden; "Safe mode" indicator.

### 3) Subject picker + Bind to active tab

- **Suggested subject** (solo-first): When no bound subject exists for the active tab, extension automatically suggests a subject candidate:
  - Shows "Suggested subject: {type}" with fingerprint preview.
  - Button "Bind" — auto-binds and shows "Bound to this tab".
  - Button "Edit" — removes suggestion, allows manual entry.
  - Suggestion cached per tabId with 10 min TTL.
- **Subject:** `subjectType` and `subjectFingerprint` (text inputs). **Save subject** stores as current subject.
- **Bind to active tab:** Uses the current tab. Asks the content script for **tab context**:
  - `tab_context` = SHA-256(domain + sorted landmark signature). Domain = hostname only (no URL stored). Landmark signature = safe landmarks (role, aria-label, data-testid) with bounded lengths.
  - Binding is stored per tabId in `chrome.storage.local` (tabId → subjectType, subjectFingerprint, tab_context_hash). Background keeps "active" binding for the currently active tab.
- Panel shows current bound subject and a short tab context hash.

**Subject candidate generation:**
- Content script computes candidates via `REQUEST_SUBJECT_CANDIDATES` message.
- Returns up to 3 candidates with `subject_type`, `subject_fingerprint`, `provider_hint`.
- Fingerprint excludes PII (emails, SSNs, amounts, invoice numbers).
- Maps known providers: Jira/Zendesk/Salesforce → "ticket", Slack → "thread", else "web_tab".

### 3) Live state summary (from SSE)

- Latest OperationalState for the current subject: state, finality, canonical, assumed, reliance, authority_stage. intent_pending / satisfies_intent if present.
- If conflict, show "Pause processing."

### 4) Run skill / Run next / Run all safe steps

When a subject is bound and (optionally) intent is pending, the panel offers:

- **Run skill** — Prefer a learned Operator Skill (OSL) for this subject; if none, fall back to the plan-engine. Calls `POST /api/sidecar/execute` with `mode: 'skill'`.
- **Run next** — Plan and enqueue the next single step. Calls `POST /api/sidecar/execute` with `mode: 'next'`.
- **Run all safe steps** — Plan and enqueue up to N steps (default 3; select 1, 3, or 5). Calls `POST /api/sidecar/execute` with `mode: 'all_safe'` and `maxSteps`.

**Request:** Body includes `orgId`, `subject_type`, `subject_fingerprint`, `tab_context: { tab_context_hash }` (from `REQUEST_TAB_CONTEXT`), `mode`, and for `all_safe` optionally `maxSteps`. Optional `expected_tab_context_hash` (from binding) for tab-context mismatch check.

**Response:** `ok`, `decision`, `plane`, `idempotencyKey?`, `usedSkill?`, `stepsPlanned`, `stepsEnqueued`, `manualLoginRequired`, `reasonCode?`. The panel maps `decision` to a short message:

- `skipped_by_contract` → "Skipped by protocol contract."
- `blocked_guardian` → "Execution paused by protocol safety."
- `blocked_by_scope` → "Blocked: missing scope binding." (See [Execution scopes](EXECUTION_SCOPES.md) and org settings to enable scopes.)
- `manual_login_required` → "Manual login required." and show **Continue**.
- `enqueued` → "Enqueued ({plane})." and refresh Activity feed; if `usedSkill` is set, show "Skill: {name} v{version}."

**Idempotency:** Repeated clicks within 60 seconds (same org, subject, mode, tab context, rounded minute) do not enqueue duplicates; the API returns `decision: 'enqueued'` with `stepsEnqueued: 0` and the same `idempotencyKey`.

**Undo window:** When a step is enqueued, the backend writes a pending feed event with an 8-second undo window. The Activity feed shows an "Undo (Ns)" button; the user can cancel the pending execution before it runs. See feed/undo behavior in the codebase.

### 5) Pending work + actions (legacy)

- From SSE: `pendingPlanCount`, `manualLoginRequiredCount`.
- **Run next** / **Run all safe steps** now use `/api/sidecar/execute` as above.
- If plan is missing: if reason indicates contract/guardian/scopes/wrong page, show "Skipped by contract" or wrong-page message; else "No plan."
- **Stop** — Cancels the current chain (when using the legacy run-one-plan flow).

### 6) Manual login "Continue"

- If `/api/sidecar/execute` returns `decision: 'manual_login_required'` or `reasonCode` includes `tab_context_mismatch`, `auth_like_page`, or `password_detected`, the panel shows:
  - Banner: "Manual login required. Execution will continue after you sign in."
  - Button: "Open login page" — Opens same domain root or /login if detected safely.
  - Button: "Continue" — Re-requests tab context hash, re-calls `/api/sidecar/execute` with `mode: 'all_safe'` and fresh `tab_context_hash`. If still mismatch, shows "You are on a different page. Return to the original tab."

**Hard safety:** Never attempts to click/type on auth pages. User signs in manually; execution continues after Continue.

### Wrong page

- If `/plan` returns `manualLoginRequired` with reason `wrong_page` (tab_context does not match the context stored when the plan was created), the panel shows a wrong-page message. User can open the correct tab and bind again, or click Continue to retry.

## Content script: safe landmarks and tab context

- **Safe landmarks only:** Elements with `role`, `aria-label`, or `data-testid`. Lengths capped: role ≤ 32, ariaLabel ≤ 80, testId ≤ 64. No scraping of innerText or PII.
- **Tab context hash:** `computeTabContextHash()` = SHA-256(hostname + "|" + sorted landmark signature). Exposed via message `SIDECAR_GET_TAB_CONTEXT` → `{ tab_context_hash, domain, landmark_count }` (no URL).
- **Runner:** Steps: navigate, findLandmarks, click, type, select, assert. **Hard stops:** Any target that is a password input, or step that would interact with password fields → abort with `manual_login_required`. URL path containing auth/login-like segments (e.g. /login, /signin, /auth, /oauth, /sso) → treat as `manual_login_required`. Type step refuses to type if selector matches password-like fields.

## Background

- SSE: `GET /api/sidecar/stream` with Bearer token, `credentials: 'omit'`. Last payload and `sseConnectedAt` stored; broadcast `PANEL_STATE_UPDATE` to panel. On 401, set unauthorized and stop SSE.
- Tab bindings: stored per tabId; on tab activated, update active binding for panel.
- Messages: `GET_TOKEN`, `SET_TOKEN`, `CLEAR_TOKEN`, `REQUEST_TAB_CONTEXT` (forwards to content script), `REQUEST_SUBJECT_CANDIDATES` (forwards to content script), `BIND_TO_TAB`, `GET_ACTIVE_BINDING`, `RUN_PLAN`, `RETRY_STREAM`.

## Cross-Browser Support

- **Chrome/Edge**: Full MV3 support with side panel.
- **Firefox**: MV3 compatible with fallback to tab/popup when `chrome.sidePanel` unavailable.
- **Build**: Run `npm run ext:build` to build all browser variants to `packages/sidecar-extension/dist/`.
- **Compatibility shim**: `openPanel()` abstraction handles browser differences automatically.

## Version Safety

- Extension sends `X-ExecutionOS-Ext-Version` and `X-ExecutionOS-Ext-Proto: 1` headers on all API calls.
- Server responds with `X-ExecutionOS-Min-Ext-Version` when extension is outdated.
- Panel shows "Update required" banner with "Open store listing" button (browser-specific).
- Pairing never blocked by version; only execution blocked if protocol incompatible.

## Self-Healing (Reconnect)

- If SSE 401 or any API 401 → panel shows "Reconnect required" status.
- "Reconnect" button automatically re-runs seamless pairing flow (no manual token entry).
- Mobile console: Same reconnect behavior via "Reconnect" button.
- Zero support load: Token rotation handled automatically.

## Security

- Extension **never** reads passwords or secrets. Hard stop on password fields and auth pages.
- Only safe landmarks (role, aria-label, data-testid, bounded lengths). No PII collection.
- Protocol safety: if plan response indicates skippedByContract, manualLoginRequired, or guardian/scope blocked, panel shows it and does not force execution.
- Device token in `chrome.storage.local` only. No tokens in page DOM, logs, or error strings.
- All API requests: `Authorization: Bearer <deviceToken>`, `credentials: 'omit'`.
- Error redaction: All errors use structured error codes. Tokens, org IDs, device IDs redacted from error messages.
- Rate limiting: Client-side cooldown (1s) between execute calls. Buttons disabled while request in flight.
- Subject candidates: PII patterns (emails, SSNs, amounts, invoice numbers) stripped from fingerprints.

## Endpoints

- `POST /api/sidecar/device/register` — Body: `pairing_token`, `device_label`, `deviceId`. Returns `{ token, expiresInSeconds, deviceId }`. No cookies.
- `GET /api/sidecar/stream` — SSE. Bearer token.
- `POST /api/sidecar/plan` — Body: `subjectType`, `fingerprint`, optional `tab_context`. Returns state + optional plan; may set `manualLoginRequired`, `reason` (e.g. wrong_page, missing_scope_binding).
- `POST /api/sidecar/execute` — Body: `orgId`, `subject_type`, `subject_fingerprint`, optional `tab_context`, `mode` ('skill' | 'next' | 'all_safe'), optional `maxSteps`, optional `desired_state`, optional `expected_tab_context_hash`. Returns `{ ok, decision, plane, idempotencyKey?, usedSkill?, stepsPlanned, stepsEnqueued, manualLoginRequired, reasonCode? }`. Auth: Bearer device token. Used by "Run skill", "Run next", "Run all safe steps".
- `POST /api/sidecar/report` — Body: `subjectType`, `fingerprint`, `tab_context`, `state`, `executionEventId?`, `manualLoginRequired?`, `skippedByContract?`, `observationAllowlistOnly?`, `source: 'sidecar'`.
- `POST /api/sidecar/undo` — Body: `event_id`, `undo_token`. Cancels a pending execution before the undo window expires.

## Build / load

- `packages/sidecar-extension/`. No build step; load as unpacked in `chrome://extensions`.
- Scripts: `src/crypto.js` (SHA-256), `src/content.js`, `src/background.js`, `src/panel.html` + `src/panel.js`.
- Stream: background connects with backoff (max 30 s). On 401, token cleared and panel shown "Device token invalid or rotated. Re-pair or refresh."
