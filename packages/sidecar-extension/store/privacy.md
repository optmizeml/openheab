# ExecutionOS Sidecar — Privacy Policy

## Data We Store

- **Device token**: Stored locally in browser extension storage (`chrome.storage.local`). Used for authentication. Never sent to third parties.
- **Subject bindings**: Stored locally per tab. Includes subject type and fingerprint (no PII).
- **Tab context hash**: Computed from page landmarks (role, aria-label, data-testid). No URLs or page content stored.

## Data We DO NOT Store

- **Passwords**: Never read, stored, or transmitted.
- **Personal information**: No emails, names, SSNs, credit cards, or invoice numbers stored.
- **Page content**: No DOM scraping or text extraction beyond safe landmarks.
- **Cross-site data**: No data shared between websites.
- **Third-party tracking**: No analytics, cookies, or tracking scripts.

## What We Access

- **Active tab only**: Content script runs only on the currently active tab.
- **Safe landmarks only**: Reads `role`, `aria-label`, `data-testid` attributes (bounded lengths).
- **No background crawling**: Does not scan hidden or background tabs.
- **No password fields**: Hard stop on any password input detection.

## Data Transmission

- **API calls**: Device token sent as Bearer token in Authorization header.
- **No cookies**: All requests use `credentials: 'omit'`.
- **No PII in URLs**: Subject fingerprints exclude PII patterns.

## User Control

- **Pairing**: User-initiated only. Can disconnect at any time.
- **Execution**: User-initiated only. Can undo pending executions (8-second window).
- **Data deletion**: Clearing extension storage removes all local data.
