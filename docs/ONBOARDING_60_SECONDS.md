# Onboarding in 60 Seconds

Solo-first pairing for Chrome sidecar. Zero-friction installation and first execution.

## Solo User Flow (60 seconds)

1. **Install extension** — Open `/public/install`. Step 1: Install extension. Step 2: Open extension. Step 3: Click Pair.

2. **Seamless pairing** — Extension detects active browser session, requests pairing session automatically, registers device, shows "Connected." No manual token entry.

3. **Suggested subject** — Extension automatically suggests a subject for the current website. Click "Bind" to bind to the active tab.

4. **Run all safe steps** — Click "Run all safe steps" (primary CTA). Execution enqueues, Activity feed shows pending with undo countdown.

5. **Result** — Execution completes as executed/skipped/blocked with clear reason. If manual login required, user logs in manually, clicks Continue, plan re-runs safely.

## Manual Login Loop

When execution requires manual login:
- Banner: "Manual login required. Execution will continue after you sign in."
- Button: "Open login page" (opens same domain root or /login if detected safely).
- Button: "Continue" — re-requests tab context, re-calls execute with fresh context.
- If still mismatch: "You are on a different page. Return to the original tab."

**Hard safety:** Never attempts to click/type on auth pages. User signs in manually; execution continues after Continue.

## Pairing API (Seamless)

- `POST /api/public/pair/session` — Creates pairing session, stores `executionos_pair_session` cookie (60s TTL, single-use). Requires authenticated session.
- `POST /api/public/pair/claim` — Claims session, generates device token, creates personal organization if needed, registers device. Returns `{ device_token, organization_id, paired: true }`.
- `GET /api/public/pair/session/status` — Checks session status. Returns `{ status: "waiting" | "claimed" | "expired", guidance: string }`.

**Security:** Pairing requires authenticated session cookie. Token TTL: 60 seconds, single-use, device-scoped. Never exposed in UI.

## Solo Default Settings

On first successful pair for a solo user:
- Server-side: Creates minimal safe scopes automatically (non-destructive: comment, note, message, attach_reference, repair_drift).
- Autopilot remains OFF by default.
- Feed event: "System is ready to execute safe steps. Choose a subject to begin."

## Suggested Subject

Extension automatically suggests subject candidates from current page:
- Computes `SubjectCandidate` list: domain + stable landmark signature (tab_context hash + top roles/aria labels).
- Candidate fingerprint excludes PII (no emails, names, invoice numbers, amounts).
- Uses only safe DOM hints: role, aria-label, data-testid, URL path segments (bounded length) with PII regex stripping.
- Maps known providers: Jira/Zendesk/Salesforce → "ticket", Slack → "thread", else "web_tab".
- Suggestion cached per tabId with 10 min TTL to avoid flicker.

## Mobile Path (Fallback)

When extension isn't possible (mobile devices):
1. Open `/public/mobile` (requires authentication).
2. Click "Pair this device" — uses same seamless pairing session flow.
3. Enter subject type, fingerprint, and context label.
4. Click "Run all safe steps" — execution uses connectors plane when available.
5. If no connector plane → shows "Use desktop/extension or connect a provider".

**Mobile tab context:** `hostname + context_label + provider_hint` (no DOM reading).

## Legacy Pairing (Org Members)

For organization members using pairing tokens:
- `POST /api/onboard/pairing-token` (INTERNAL_UI): body `{ organizationId }`. Returns `{ token, expiresAt, expiresInSeconds, allowedUsage }`.
- `POST /api/sidecar/device/register`: body `{ pairing_token, deviceId, device_label? }`. Returns `{ token, expiresInSeconds, deviceId }`.

## Browser-Specific Install Pages

- `/public/install/chrome` — Chrome Web Store + direct zip
- `/public/install/edge` — Edge Add-ons + direct zip
- `/public/install/firefox` — Firefox Add-ons + direct zip

Each shows 3-step guide with browser-specific store links.
