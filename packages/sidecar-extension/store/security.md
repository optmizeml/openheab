# ExecutionOS Sidecar — Security Model

## Token Storage

- **Device token**: Stored in `chrome.storage.local` only. Never in DOM, cookies, or localStorage.
- **No token exposure**: Tokens never shown in UI, logs, or error messages.
- **Token rotation**: Automatic re-pairing when token expires or rotates.

## Password Protection

- **Hard stop**: Extension never reads, types, or submits passwords.
- **Password detection**: Automatically detects password fields and stops execution.
- **Auth page detection**: Treats login/signin/auth pages as manual login required.

## Execution Safety

- **Protocol gates**: Execution blocked when:
  - Guardian mode is unsafe/halted
  - Subject state is assumed or must_rely
  - Finality is irreversible
  - Missing required scopes
- **Non-destructive only**: When guardian is degraded, only safe actions allowed (comment, note, message, attach_reference, repair_drift).

## Network Security

- **HTTPS only**: All API calls use HTTPS.
- **Bearer tokens**: Device token sent as Bearer token in Authorization header.
- **No cookies**: All requests use `credentials: 'omit'`.
- **No cross-site**: All requests go to ExecutionOS servers only.

## Content Script Safety

- **Safe landmarks only**: Reads only `role`, `aria-label`, `data-testid` (bounded lengths).
- **No PII extraction**: Strips emails, SSNs, amounts, invoice numbers from fingerprints.
- **No DOM manipulation**: Never modifies page DOM except user-initiated actions.
- **No background scanning**: Only scans active tab.
